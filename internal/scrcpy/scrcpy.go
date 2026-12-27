// Package scrcpy формирует аргументы командной строки для scrcpy.
package scrcpy

import (
	"fmt"

	"github.com/Fal00n/wvlgcast/internal/config"
)

// BuildArgs собирает аргументы scrcpy из настроек и serial устройства.
func BuildArgs(serial string, s config.Settings) []string {
	args := []string{"-s", serial}

	if s.MaxFPS > 0 {
		args = append(args, fmt.Sprintf("--max-fps=%d", s.MaxFPS))
	}
	if s.MaxSize > 0 {
		args = append(args, fmt.Sprintf("--max-size=%d", s.MaxSize))
	}
	if s.VideoBitRate != "" {
		args = append(args, "--video-bit-rate="+s.VideoBitRate)
	}
	if s.VideoCodec != "" {
		args = append(args, "--video-codec="+s.VideoCodec)
	}

	if s.Audio {
		if s.AudioCodec != "" {
			args = append(args, "--audio-codec="+s.AudioCodec)
		}
		if s.AudioBitRate != "" {
			args = append(args, "--audio-bit-rate="+s.AudioBitRate)
		}
	} else {
		args = append(args, "--no-audio")
	}

	if s.WindowTitle != "" {
		args = append(args, "--window-title="+s.WindowTitle)
	}
	if s.Borderless {
		args = append(args, "--window-borderless")
	}
	if s.Fullscreen {
		args = append(args, "--fullscreen")
	}
	if s.AlwaysOnTop {
		args = append(args, "--always-on-top")
	}
	if s.StayAwake {
		args = append(args, "--stay-awake")
	}
	if s.TurnScreenOff {
		args = append(args, "--turn-screen-off")
	}
	if s.PrintFPS {
		args = append(args, "--print-fps")
	}

	return args
}
