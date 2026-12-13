# iAlarm (Antifurto365)

Schalten und überwachen Sie Ihre iAlarm / Antifurto365 Alarmzentrale über Ihr lokales Netzwerk direkt in Gladys.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **iAlarm (Antifurto365)** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und füllen Sie aus:

- **IP-Adresse der Zentrale**: lokale Adresse der Zentrale (vergeben Sie ihr im Router eine feste IP);
- **Port der Zentrale**: 18034, sofern nicht geändert;
- **Aktualisierungsintervall**: wie oft die Zentrale gelesen wird (standardmäßig 30 s, mindestens 10 s).

Mit **Verbindung testen** prüfen Sie die Adresse. Die Zentrale wird direkt in Ihrem Netzwerk angesprochen (kein Konto, keine Cloud). Lassen Sie die iAlarm-App nicht gleichzeitig geöffnet: die Zentrale akzeptiert nur wenige gleichzeitige Verbindungen.

## Verwendung

Öffnen Sie den Tab **Erkennung** und fügen Sie die Zentrale hinzu (Kennung: MAC-Adresse). Sie bietet drei Funktionen:

- **Scharf** (Schalter): ein schaltet die Zentrale scharf (abwesend), aus schaltet sie unscharf;
- **Modus**: unscharf, scharf (abwesend) oder scharf (anwesend);
- **Alarm ausgelöst**: aktiv, wenn bei scharfer Zentrale eine Zone Alarm meldet.

Der Zustand wird bei jedem Aktualisierungsintervall und nach jedem Befehl gelesen.

## Szenen und Dashboards

**Auslöser**: _Alarmstatus geändert_ (Filter auf den neuen Status), _Alarm ausgelöst_ und _Zentrale nicht erreichbar_ (nach drei fehlgeschlagenen Lesungen).

**Aktionen**: scharf (abwesend), scharf (anwesend), unscharf, Alarm abbrechen, Status lesen. Jede liefert den resultierenden `status`.

**Widget**: _Alarm_ zeigt den Status (grün unscharf, blau scharf, rot Alarm) mit Schaltflächen zum Scharf-/Unscharfschalten und Abbrechen des Alarms.

## Hilfe

Fragen oder Probleme? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-ialarm-antifurto365/issues).
