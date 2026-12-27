// Package singleinstance не даёт открыть второй экземпляр приложения.
// Используется именованный мьютекс Windows: второй запуск видит, что
// мьютекс уже существует.
package singleinstance

import (
	"syscall"
	"unsafe"
)

const errorAlreadyExists = 183

var (
	kernel32     = syscall.NewLazyDLL("kernel32.dll")
	user32       = syscall.NewLazyDLL("user32.dll")
	procCreate   = kernel32.NewProc("CreateMutexW")
	procClose    = kernel32.NewProc("CloseHandle")
	procMessageB = user32.NewProc("MessageBoxW")
)

// Acquire пытается захватить мьютекс с указанным именем.
// Возвращает already = true, если приложение уже запущено.
// release освобождает мьютекс — вызывать при выходе.
func Acquire(name string) (already bool, release func(), err error) {
	ptr, err := syscall.UTF16PtrFromString(name)
	if err != nil {
		return false, func() {}, err
	}
	handle, _, callErr := procCreate.Call(0, 0, uintptr(unsafe.Pointer(ptr)))
	if handle == 0 {
		return false, func() {}, callErr
	}
	close := func() { _, _, _ = procClose.Call(handle) }
	if errno, ok := callErr.(syscall.Errno); ok && errno == errorAlreadyExists {
		return true, close, nil
	}
	return false, close, nil
}

// Notice показывает простое окно с сообщением.
func Notice(title, text string) {
	t, _ := syscall.UTF16PtrFromString(title)
	m, _ := syscall.UTF16PtrFromString(text)
	// MB_OK | MB_ICONINFORMATION | MB_SETFOREGROUND
	_, _, _ = procMessageB.Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), 0x00000040|0x00010000)
}
