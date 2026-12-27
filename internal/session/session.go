// Package session запускает и останавливает процесс scrcpy, читает его вывод.
package session

import (
	"bufio"
	"fmt"
	"io"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"sync"
	"syscall"
	"time"

	"github.com/Fal00n/wvlgcast/internal/config"
	"github.com/Fal00n/wvlgcast/internal/logging"
	"github.com/Fal00n/wvlgcast/internal/safe"
	"github.com/Fal00n/wvlgcast/internal/scrcpy"
)

const createNoWindow = 0x08000000

var (
	reFPS = regexp.MustCompile(`(\d+)\s+fps`)
	reRes = regexp.MustCompile(`:\s*(\d+)x(\d+)`)
)

// Session управляет жизненным циклом процесса scrcpy.
type Session struct {
	mu         sync.Mutex
	scrcpyPath string
	log        *logging.Log
	cmd        *exec.Cmd
	running    bool

	OnFPS  func(int)
	OnRes  func(string)
	OnExit func(error)
}

// New создаёт менеджер сессии.
func New(scrcpyPath string, log *logging.Log) *Session {
	return &Session{scrcpyPath: scrcpyPath, log: log}
}

// Running сообщает, идёт ли трансляция.
func (s *Session) Running() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.running
}

// Start запускает scrcpy для указанного устройства.
func (s *Session) Start(serial string, settings config.Settings) error {
	s.mu.Lock()
	if s.running {
		s.mu.Unlock()
		return fmt.Errorf("трансляция уже запущена")
	}

	args := scrcpy.BuildArgs(serial, settings)
	if s.log != nil {
		s.log.Info("Запуск scrcpy: scrcpy %v", args)
	}
	cmd := exec.Command(s.scrcpyPath, args...)
	cmd.Dir = filepath.Dir(s.scrcpyPath)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}

	pr, pw := io.Pipe()
	cmd.Stdout = pw
	cmd.Stderr = pw

	if err := cmd.Start(); err != nil {
		s.mu.Unlock()
		_ = pw.Close()
		_ = pr.Close()
		return err
	}
	s.cmd = cmd
	s.running = true
	s.mu.Unlock()

	safe.Go(s.log, "чтение вывода scrcpy", func() {
		sc := bufio.NewScanner(pr)
		sc.Buffer(make([]byte, 64*1024), 1024*1024)
		for sc.Scan() {
			s.handleLine(sc.Text())
		}
	})

	safe.Go(s.log, "ожидание scrcpy", func() {
		err := cmd.Wait()
		_ = pw.Close()
		s.mu.Lock()
		s.running = false
		s.cmd = nil
		s.mu.Unlock()
		if s.OnExit != nil {
			s.OnExit(err)
		}
	})

	return nil
}

func (s *Session) handleLine(line string) {
	if s.log != nil {
		s.log.Info("%s", line)
	}
	if m := reFPS.FindStringSubmatch(line); m != nil {
		if v, err := strconv.Atoi(m[1]); err == nil && s.OnFPS != nil {
			s.OnFPS(v)
		}
	}
	if m := reRes.FindStringSubmatch(line); m != nil {
		if s.OnRes != nil {
			s.OnRes(m[1] + "x" + m[2])
		}
	}
}

// Stop останавливает трансляцию, завершая дерево процессов scrcpy.
func (s *Session) Stop() {
	s.mu.Lock()
	cmd := s.cmd
	running := s.running
	s.mu.Unlock()
	if !running || cmd == nil || cmd.Process == nil {
		return
	}

	pid := cmd.Process.Pid
	if s.log != nil {
		s.log.Info("Остановка scrcpy (pid %d)", pid)
	}

	kill := exec.Command("taskkill", "/PID", strconv.Itoa(pid), "/T", "/F")
	kill.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: createNoWindow}
	_ = kill.Run()

	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		s.mu.Lock()
		r := s.running
		s.mu.Unlock()
		if !r {
			return
		}
		time.Sleep(100 * time.Millisecond)
	}
}
