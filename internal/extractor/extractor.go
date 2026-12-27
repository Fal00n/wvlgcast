// Package extractor распаковывает встроенные бинарники adb/scrcpy и проверяет их по SHA-256.
package extractor

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/Fal00n/wvlgcast/internal/logging"
)

type manifest map[string]string // относительный путь -> sha256

// Ensure распаковывает бинарники из assets (каталог srcRoot) в dstDir,
// если их нет или они изменились. Возвращает путь к каталогу с бинарниками.
func Ensure(assets fs.FS, srcRoot, dstDir string, log *logging.Log) (string, error) {
	embedded, err := hashFS(assets, srcRoot)
	if err != nil {
		return "", err
	}

	manifestPath := filepath.Join(dstDir, ".manifest.json")
	if onDisk, err := readManifest(manifestPath); err == nil && equalManifests(embedded, onDisk) {
		return dstDir, nil
	}

	if log != nil {
		log.Info("Распаковка компонентов в %s", dstDir)
	}

	for rel := range embedded {
		src := filepath.ToSlash(filepath.Join(srcRoot, rel))
		data, err := fs.ReadFile(assets, src)
		if err != nil {
			return "", err
		}
		dst := filepath.Join(dstDir, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(dst), 0o755); err != nil {
			return "", err
		}
		if err := os.WriteFile(dst, data, 0o755); err != nil {
			return "", err
		}
	}

	if err := writeManifest(manifestPath, embedded); err != nil {
		return "", err
	}
	return dstDir, nil
}

func hashFS(assets fs.FS, srcRoot string) (manifest, error) {
	m := manifest{}
	err := fs.WalkDir(assets, srcRoot, func(p string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if d.IsDir() {
			return nil
		}
		rel, err := filepath.Rel(srcRoot, p)
		if err != nil {
			return err
		}
		data, err := fs.ReadFile(assets, p)
		if err != nil {
			return err
		}
		sum := sha256.Sum256(data)
		m[filepath.ToSlash(rel)] = hex.EncodeToString(sum[:])
		return nil
	})
	if err != nil {
		return nil, err
	}
	return m, nil
}

func readManifest(path string) (manifest, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var m manifest
	if err := json.Unmarshal(data, &m); err != nil {
		return nil, err
	}
	return m, nil
}

func writeManifest(path string, m manifest) error {
	data, err := json.MarshalIndent(m, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

func equalManifests(a, b manifest) bool {
	if len(a) != len(b) {
		return false
	}
	for k, v := range a {
		if b[k] != v {
			return false
		}
	}
	return true
}
