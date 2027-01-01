// V35.0 : journal du chat exportable, entièrement côté navigateur.
// Rien n'est envoyé ni stocké sur le serveur : on assemble les messages déjà vus dans la page
// (historique de la salle, messages en direct, murmures, annonces d'arrivée/départ, modifications).
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ChatJournal = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const APP = "webrtc-call-chat-journal";
  const VERSION = 1;

  function cleanText(value, maxLength) {
    const text = typeof value === "string" ? value : "";
    return text.replace(/\r\n?/g, "\n").slice(0, maxLength || 20000);
  }

  function pad(value) { return String(value).padStart(2, "0"); }

  function formatTime(timestamp) {
    const date = new Date(Number(timestamp) || Date.now());
    if (Number.isNaN(date.getTime())) return "";
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function normalizeAttachment(value) {
    if (!value || typeof value !== "object") return null;
    const name = cleanText(value.name, 240).trim();
    if (!name) return null;
    return {
      name,
      type: cleanText(value.type, 120),
      size: Number.isFinite(Number(value.size)) ? Math.max(0, Number(value.size)) : 0,
      image: value.image === true,
    };
  }

  function normalizeEntry(value) {
    if (!value || typeof value !== "object") return null;
    const kind = value.kind === "system" ? "system" : "message";
    const text = cleanText(value.text, 20000).trim();
    const attachments = Array.from(value.attachments || [], normalizeAttachment).filter(Boolean).slice(0, 8);
    if (kind === "message" && !text && !attachments.length) return null;
    if (kind === "system" && !text) return null;
    return {
      id: cleanText(value.id, 120),
      time: Number(value.time) || Date.now(),
      kind,
      name: cleanText(value.name, 120) || (kind === "system" ? "Système" : "Anonyme"),
      text,
      private: value.private === true,
      to: cleanText(value.to, 64),
      edited: value.edited === true,
      attachments,
    };
  }

  // Construit le document exporté : { app, version, room, exportedAt, entries }.
  function build(entries, meta) {
    const options = meta || {};
    const exportedAt = Number(options.exportedAt) || Date.now();
    return {
      app: APP,
      version: VERSION,
      room: cleanText(options.room, 40),
      roomName: cleanText(options.roomName, 80),
      exportedAt,
      entries: Array.from(entries || [], normalizeEntry).filter(Boolean),
    };
  }

  function attachmentLine(attachment) {
    const label = attachment.image ? "image" : "fichier";
    return `    [${label}] ${attachment.name}${attachment.size ? ` (${attachment.size} octets)` : ""}`;
  }

  // Journal lisible : une ligne par message, les pièces jointes sur une ligne indentée.
  function toText(entries, meta) {
    const document = build(entries, meta);
    const title = document.roomName || document.room || "Salle";
    const lines = [
      "WebRTC Call — Journal du chat",
      `Salle : ${title}${document.room && document.room !== title ? ` (${document.room})` : ""}`,
      `Exporté le : ${formatTime(document.exportedAt)}`,
      `Messages : ${document.entries.length}`,
      "",
    ];
    document.entries.forEach((entry) => {
      const stamp = formatTime(entry.time);
      if (entry.kind === "system") {
        lines.push(`[${stamp}] — ${entry.text}`);
        return;
      }
      const target = entry.private ? ` → ${entry.to || "quelqu'un"}` : "";
      const edited = entry.edited ? " (modifié)" : "";
      lines.push(`[${stamp}] ${entry.name}${target}${edited} : ${entry.text}`);
      entry.attachments.forEach((attachment) => lines.push(attachmentLine(attachment)));
    });
    lines.push("");
    return lines.join("\n");
  }

  function toJson(entries, meta) {
    return JSON.stringify(build(entries, meta), null, 2);
  }

  function safeFilePart(value) {
    return String(value || "")
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
  }

  function fileName(meta, extension) {
    const options = meta || {};
    const when = new Date(Number(options.exportedAt) || Date.now());
    const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(when.getHours())}${pad(when.getMinutes())}`;
    const room = safeFilePart(options.roomName || options.room) || "salle";
    return `journal-chat-${room}-${stamp}.${extension === "json" ? "json" : "txt"}`;
  }

  // Contenu et nom du fichier, sans DOM : le client crée le Blob et le lien de téléchargement.
  function exportFile(entries, meta, format) {
    const type = format === "json" ? "json" : "txt";
    return {
      type,
      name: fileName(meta, type),
      mime: type === "json" ? "application/json;charset=utf-8" : "text/plain;charset=utf-8",
      body: type === "json" ? toJson(entries, meta) : toText(entries, meta),
    };
  }

  return { APP, VERSION, formatTime, build, toText, toJson, fileName, exportFile };
});
