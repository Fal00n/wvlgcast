package scrcpy

import (
	"strings"
	"testing"

	"github.com/Fal00n/wvlgcast/internal/config"
)

func argsString(args []string) string { return strings.Join(args, " ") }

func TestBuildArgsWifiWithSound(t *testing.T) {
	s := config.Default()
	s.MaxFPS = 120
	s.MaxSize = 1440
	s.VideoBitRate = "40M"
	s.VideoCodec = "h264"
	s.Audio = true
	s.AudioCodec = "opus"
	s.AudioBitRate = "128K"
	s.WindowTitle = "wvlgCast"
	s.PrintFPS = true

	got := argsString(BuildArgs("192.168.1.50:37123", s))
	want := "-s 192.168.1.50:37123 --max-fps=120 --max-size=1440 --video-bit-rate=40M --video-codec=h264 --audio-codec=opus --audio-bit-rate=128K --window-title=wvlgCast --stay-awake --print-fps"
	if got != want {
		t.Errorf("аргументы не совпали\nполучено: %s\nожидалось: %s", got, want)
	}
}

func TestBuildArgsNoAudioAndNative(t *testing.T) {
	s := config.Default()
	s.MaxFPS = 0
	s.MaxSize = 0
	s.Audio = false
	s.PrintFPS = false
	s.StayAwake = false

	got := argsString(BuildArgs("R5GL0000001", s))
	if !strings.HasPrefix(got, "-s R5GL0000001 ") {
		t.Errorf("неверный serial: %s", got)
	}
	if strings.Contains(got, "--max-fps") || strings.Contains(got, "--max-size") {
		t.Errorf("ограничения не должны попадать при нуле: %s", got)
	}
	if !strings.Contains(got, "--no-audio") {
		t.Errorf("ожидался --no-audio: %s", got)
	}
	if strings.Contains(got, "--audio-codec") {
		t.Errorf("кодек не нужен без звука: %s", got)
	}
	if strings.Contains(got, "--print-fps") {
		t.Errorf("--print-fps выключен: %s", got)
	}
}

func TestBuildArgsWindowFlags(t *testing.T) {
	s := config.Default()
	s.Borderless = true
	s.Fullscreen = true
	s.AlwaysOnTop = true

	got := argsString(BuildArgs("dev", s))
	for _, f := range []string{"--window-borderless", "--fullscreen", "--always-on-top"} {
		if !strings.Contains(got, f) {
			t.Errorf("нет флага %s: %s", f, got)
		}
	}
}

func TestBuildArgsStartsWithSerial(t *testing.T) {
	args := BuildArgs("serial-1", config.Default())
	if len(args) < 2 || args[0] != "-s" || args[1] != "serial-1" {
		t.Errorf("аргументы должны начинаться с -s <serial>: %v", args)
	}
}
