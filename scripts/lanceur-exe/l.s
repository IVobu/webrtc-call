.intel_syntax noprefix
.equ BASE,0x400000
.section .text
.globl _start
_start:
  sub rsp,0x38
  xor ecx,ecx
  lea rdx,[rip+path]
  mov r8d,32767
  call qword ptr [rip+i_GetModuleFileNameW]
  test eax,eax
  jz fail
  cmp eax,32767
  jae fail
  lea rdx,[rip+path]
1: dec eax
  js fail
  cmp word ptr [rdx+rax*2],92
  jne 1b
  mov word ptr [rdx+rax*2],0
  /* racine d'un disque : garder la barre oblique */
  cmp eax,2
  jne 2f
  mov dword ptr [rdx+4],92
2: lea rcx,[rip+path]
  call qword ptr [rip+i_SetCurrentDirectoryW]
  test eax,eax
  jz fail
  lea rcx,[rip+vbs]
  call qword ptr [rip+i_GetFileAttributesW]
  cmp eax,-1
  je fail
  xor ecx,ecx
  lea rdx,[rip+verb]
  lea r8,[rip+prog]
  lea r9,[rip+args]
  mov qword ptr [rsp+0x20],0
  mov qword ptr [rsp+0x28],1
  call qword ptr [rip+i_ShellExecuteW]
  cmp rax,32
  jle fail
  xor ecx,ecx
  jmp done
fail:
  xor ecx,ecx
  lea rdx,[rip+msg]
  lea r8,[rip+title]
  mov r9d,0x10
  call qword ptr [rip+i_MessageBoxW]
  mov ecx,1
done:
  call qword ptr [rip+i_ExitProcess]

.section .data
idt:
  .long ilt_k-BASE,0,0,n_k-BASE,iat_k-BASE
  .long ilt_s-BASE,0,0,n_s-BASE,iat_s-BASE
  .long ilt_u-BASE,0,0,n_u-BASE,iat_u-BASE
  .long 0,0,0,0,0
.globl idt_end
idt_end:
.macro imp lib, fns:vararg
  .balign 8
ilt_\lib:
  .irp f,\fns
  .quad h_\f-BASE
  .endr
  .quad 0
iat_\lib:
  .irp f,\fns
i_\f: .quad h_\f-BASE
  .endr
  .quad 0
  .irp f,\fns
  .balign 2
h_\f: .word 0
  .asciz "\f"
  .endr
.endm
imp k,GetModuleFileNameW,SetCurrentDirectoryW,GetFileAttributesW,ExitProcess
imp s,ShellExecuteW
imp u,MessageBoxW
n_k: .asciz "KERNEL32.dll"
n_s: .asciz "SHELL32.dll"
n_u: .asciz "USER32.dll"
.balign 2
vbs: .short 76,97,110,99,101,114,32,87,101,98,82,84,67,46,118,98,115,0
verb: .short 111,112,101,110,0
prog: .short 119,115,99,114,105,112,116,46,101,120,101,0
args: .short 47,47,110,111,108,111,103,111,32,34,76,97,110,99,101,114,32,87,101,98,82,84,67,46,118,98,115,34,0
title: .short 87,101,98,82,84,67,32,67,97,108,108,0
msg: .short 73,109,112,111,115,115,105,98,108,101,32,100,101,32,108,97,110,99,101,114,32,87,101,98,82,84,67,32,67,97,108,108,46,10,10,76,97,105,115,115,101,32,99,101,32,102,105,99,104,105,101,114,32,46,101,120,101,32,100,97,110,115,32,108,101,32,100,111,115,115,105,101,114,32,100,117,32,112,114,111,106,101,116,44,32,224,32,99,244,116,233,32,100,101,32,171,32,76,97,110,99,101,114,32,87,101,98,82,84,67,46,118,98,115,32,187,32,40,101,120,116,114,97,105,115,32,100,39,97,98,111,114,100,32,108,101,32,90,73,80,41,46,0
.balign 2
path: .zero 65536
