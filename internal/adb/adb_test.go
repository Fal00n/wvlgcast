package adb

import "testing"

func TestParseDevices(t *testing.T) {
	out := `List of devices attached
R5GL0000001            device usb:1-1 product:m3qxxx model:SM_S948B device:m3q transport:usb
192.168.1.50:5555    device product:m3qxxx model:SM_S948B device:m3q transport_id:2
192.168.1.50:5556    unauthorized
* daemon not running; starting now at tcp:5037
`
	devs := parseDevices(out)
	if len(devs) != 3 {
		t.Fatalf("получено %d устройств, ожидалось 3: %+v", len(devs), devs)
	}

	usb := devs[0]
	if usb.Serial != "R5GL0000001" || usb.State != "device" || usb.Transport != "usb" {
		t.Errorf("usb-устройство разобрано неверно: %+v", usb)
	}
	if usb.Model != "SM_S948B" || usb.Product != "m3qxxx" {
		t.Errorf("поля usb-устройства разобраны неверно: %+v", usb)
	}

	tcp := devs[1]
	if tcp.Serial != "192.168.1.50:5555" || tcp.Transport != "tcpip" {
		t.Errorf("tcp-устройство разобрано неверно: %+v", tcp)
	}
	if tcp.Address != "192.168.1.50:5555" {
		t.Errorf("адрес tcp-устройства не заполнен: %+v", tcp)
	}

	if devs[2].State != "unauthorized" {
		t.Errorf("состояние не разобрано: %+v", devs[2])
	}
}

func TestParseDevicesEmpty(t *testing.T) {
	if devs := parseDevices("List of devices attached\n\n"); len(devs) != 0 {
		t.Errorf("ожидался пустой список, получено %+v", devs)
	}
}

func TestParseMdns(t *testing.T) {
	out := `List of discovered mdns services
adb-R5GL0000001-abc  _adb-tls-connect._tcp  192.168.1.50:37123
adb-R5GL0000001-def  _adb-tls-pairing._tcp  192.168.1.50:40001
`
	svcs := parseMdns(out)
	if len(svcs) != 2 {
		t.Fatalf("получено %d сервисов, ожидалось 2: %+v", len(svcs), svcs)
	}
	if svcs[0].Service != "_adb-tls-connect._tcp" || svcs[0].Address != "192.168.1.50:37123" {
		t.Errorf("сервис разобран неверно: %+v", svcs[0])
	}
	if svcs[1].Service != "_adb-tls-pairing._tcp" {
		t.Errorf("сервис сопряжения разобран неверно: %+v", svcs[1])
	}
}

func TestOneline(t *testing.T) {
	got := oneline("first\r\nsecond\nthird")
	if got != "first | second | third" {
		t.Errorf("oneline вернул %q", got)
	}
}
