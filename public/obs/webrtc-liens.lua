-- WebRTC Call : met à jour tout seul les liens des sources navigateur quand l'adresse du site change.
-- Installation : OBS > Outils > Scripts > + > choisir ce fichier. Rien d'autre à installer. (Windows)
-- Le script écoute uniquement sur ce PC (127.0.0.1). La page du site lui envoie la clé du lien ; le navigateur
-- ajoute lui-même l'adresse du site (en-tête Origin). Seules les sources qui portent cette clé sont modifiées.

local obs = obslua
local ffi = require("ffi")
local bit = require("bit")

local PORT = 47615
local WINDOWS = ffi.os == "Windows"

pcall(ffi.cdef, [[
  typedef struct { uint16_t family; uint16_t port; uint32_t addr; char zero[8]; } wrtc_addr;
]])
if WINDOWS then
  pcall(ffi.cdef, [[
    int WSAStartup(uint16_t version, void *data);
    uintptr_t socket(int af, int type, int protocol);
    int bind(uintptr_t s, const wrtc_addr *a, int len);
    int listen(uintptr_t s, int backlog);
    uintptr_t accept(uintptr_t s, void *a, void *len);
    int recv(uintptr_t s, char *buf, int len, int flags);
    int send(uintptr_t s, const char *buf, int len, int flags);
    int ioctlsocket(uintptr_t s, long cmd, unsigned long *arg);
    int closesocket(uintptr_t s);
  ]])
else
  pcall(ffi.cdef, [[
    int socket(int af, int type, int protocol);
    int bind(int s, const wrtc_addr *a, int len);
    int listen(int s, int backlog);
    int accept(int s, void *a, void *len);
    long recv(int s, char *buf, size_t len, int flags);
    long send(int s, const char *buf, size_t len, int flags);
    int fcntl(int s, int cmd, ...);
    int close(int s);
    int setsockopt(int s, int level, int name, const void *value, unsigned int len);
  ]])
end

local net = WINDOWS and ffi.load("ws2_32") or ffi.C
local server = nil
local clients = {}
local buffer = ffi.new("char[4096]")

local function valid(s)
  if WINDOWS then return s ~= ffi.cast("uintptr_t", -1) end
  return s >= 0
end

local function close(s)
  if WINDOWS then net.closesocket(s) else net.close(s) end
end

local function nonblocking(s)
  if WINDOWS then
    net.ioctlsocket(s, -2147195266, ffi.new("unsigned long[1]", 1)) -- FIONBIO
  else
    net.fcntl(s, 4, ffi.new("int", 2048)) -- F_SETFL, O_NONBLOCK
  end
end

-- Remplace l'adresse dans les sources navigateur qui suivent cette clé. Renvoie (trouvées, modifiées).
local function update_sources(origin, key)
  local found, changed = 0, 0
  local sources = obs.obs_enum_sources()
  if not sources then return 0, 0 end
  for _, source in ipairs(sources) do
    if obs.obs_source_get_unversioned_id(source) == "browser_source" then
      local settings = obs.obs_source_get_settings(source)
      local url = obs.obs_data_get_string(settings, "url")
      local fragment = url:match("^https?://[^/#?]+/overlay%.html#(.+)$")
      if fragment and ("&" .. fragment .. "&"):find("&follow=" .. key .. "&", 1, true) then
        found = found + 1
        local wanted = origin .. "/overlay.html#" .. fragment
        if wanted ~= url then
          obs.obs_data_set_string(settings, "url", wanted)
          obs.obs_source_update(source, settings)
          changed = changed + 1
        end
      end
      obs.obs_data_release(settings)
    end
  end
  obs.source_list_release(sources)
  return found, changed
end

local function reply(s, status, body)
  local text = "HTTP/1.1 " .. status .. "\r\n"
    .. "Access-Control-Allow-Origin: *\r\n"
    .. "Access-Control-Allow-Methods: POST, OPTIONS\r\n"
    .. "Access-Control-Allow-Headers: Content-Type\r\n"
    .. "Access-Control-Allow-Private-Network: true\r\n"
    .. "Content-Type: application/json\r\n"
    .. "Content-Length: " .. #body .. "\r\n"
    .. "Connection: close\r\n\r\n" .. body
  net.send(s, text, #text, 0)
end

-- Renvoie true quand la requête est traitée, false s'il manque encore des données.
local function handle(client)
  local head_end = client.data:find("\r\n\r\n", 1, true)
  if not head_end then return false end
  local head = client.data:sub(1, head_end + 1)
  local body = client.data:sub(head_end + 4)
  local lower = head:lower()
  local length = tonumber(lower:match("\r\ncontent%-length:%s*(%d+)")) or 0
  if #body < length then return false end

  local method, path = head:match("^(%u+) (%S+)")
  if method == "OPTIONS" then reply(client.socket, "204 No Content", "") return true end

  local origin
  local start = lower:find("\r\norigin:", 1, true)
  if start then origin = head:sub(start + 9):match("^%s*([^\r\n]-)%s*\r\n") end
  local key = body:sub(1, length):match("^[a-f0-9]+$")
  local host = origin and origin:match("^https?://([%w%.%-]+)$")
  if origin and not host then host = origin:match("^https?://([%w%.%-]+):%d+$") end

  if method ~= "POST" or path ~= "/maj" or not host or not key or #key < 16 or #key > 32 then
    reply(client.socket, "400 Bad Request", '{"success":false}')
    return true
  end
  local found, changed = update_sources(origin, key)
  if changed > 0 then obs.script_log(obs.LOG_INFO, changed .. " source(s) mise(s) à jour vers " .. origin) end
  reply(client.socket, "200 OK", '{"success":true,"found":' .. found .. ',"changed":' .. changed .. '}')
  return true
end

local function tick()
  if not server then return end
  while #clients < 8 do
    local s = net.accept(server, nil, nil)
    if not valid(s) then break end
    nonblocking(s)
    clients[#clients + 1] = { socket = s, data = "", age = 0 }
  end
  for i = #clients, 1, -1 do
    local client = clients[i]
    local n = tonumber(net.recv(client.socket, buffer, 4096, 0))
    if n > 0 then client.data = client.data .. ffi.string(buffer, n) end
    client.age = client.age + 1
    local ok, done = pcall(handle, client)
    if not ok then obs.script_log(obs.LOG_WARNING, tostring(done)) end
    if not ok or done or n == 0 or client.age > 20 or #client.data > 8192 then
      close(client.socket)
      table.remove(clients, i)
    end
  end
end

local function start()
  if WINDOWS and net.WSAStartup(0x0202, ffi.new("char[1024]")) ~= 0 then return false end
  local s = net.socket(2, 1, 0) -- AF_INET, SOCK_STREAM
  if not valid(s) then return false end
  if not WINDOWS then net.setsockopt(s, 1, 2, ffi.new("int[1]", 1), 4) end
  local address = ffi.new("wrtc_addr")
  address.family = 2
  address.port = bit.bor(bit.lshift(bit.band(PORT, 0xff), 8), bit.rshift(PORT, 8))
  address.addr = 0x0100007f -- 127.0.0.1
  if net.bind(s, address, ffi.sizeof(address)) ~= 0 or net.listen(s, 8) ~= 0 then close(s) return false end
  nonblocking(s)
  server = s
  return true
end

function script_description()
  return "WebRTC Call : met à jour les liens de tes sources quand l'adresse du site change. Laisse ce script ajouté et garde la page de l'appel ouverte."
end

function script_load()
  if start() then
    obs.timer_add(tick, 250)
    obs.script_log(obs.LOG_INFO, "prêt (port " .. PORT .. ")")
  else
    obs.script_log(obs.LOG_WARNING, "impossible d'écouter sur le port " .. PORT .. " : redémarre OBS.")
  end
end

function script_unload()
  for _, client in ipairs(clients) do close(client.socket) end
  clients = {}
  if server then close(server) server = nil end
end
