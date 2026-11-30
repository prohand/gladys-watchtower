# Watchtower

Verfolgen Sie die Container-Updates von [Watchtower](https://containrrr.dev/watchtower/) und starten Sie sie aus Gladys: wie viele Container beim letzten Durchlauf geprüft, aktualisiert oder fehlgeschlagen sind, Szenen, wenn ein Durchlauf endet oder Watchtower offline geht, und ein Knopf „Jetzt aktualisieren“ auf dem Dashboard.

Die Integration spricht mit Watchtower ausschließlich in Ihrem lokalen Netzwerk, über seine HTTP-API. Nichts läuft über das Internet.

## Watchtower vorbereiten

Watchtower muss seine HTTP-API bereitstellen. Fügen Sie dem Watchtower-Container diese Variablen hinzu und veröffentlichen Sie seinen Port 8080:

| Variable                             | Wert                    | Warum                                                                         |
| ------------------------------------ | ----------------------- | ----------------------------------------------------------------------------- |
| `WATCHTOWER_HTTP_API_METRICS`        | `true`                  | die von Gladys gelesenen Werte (`/v1/metrics`)                                |
| `WATCHTOWER_HTTP_API_UPDATE`         | `true`                  | die aus Gladys gestarteten Aktualisierungen (`/v1/update`)                    |
| `WATCHTOWER_HTTP_API_TOKEN`          | ein langes Zufallstoken | schützt die API: Gladys sendet es mit jeder Anfrage                           |
| `WATCHTOWER_HTTP_API_PERIODIC_POLLS` | `true`                  | behält die geplanten Prüfungen bei: ohne sie deaktiviert die Update-API diese |

Zum Beispiel wird der Watchtower, der Gladys selbst aktualisiert, zu:

```bash
docker run -d \
  --name watchtower \
  --restart=always \
  -p 8080:8080 \
  -e WATCHTOWER_HTTP_API_METRICS=true \
  -e WATCHTOWER_HTTP_API_UPDATE=true \
  -e WATCHTOWER_HTTP_API_PERIODIC_POLLS=true \
  -e WATCHTOWER_HTTP_API_TOKEN=durch-ein-langes-zufallstoken-ersetzen \
  -v /var/run/docker.sock:/var/run/docker.sock \
  containrrr/watchtower --cleanup --include-restarting
```

Erzeugen Sie das Token zum Beispiel mit `openssl rand -hex 32`. Lassen Sie Port 8080 in Ihrem lokalen Netzwerk: Wer das Token besitzt, kann Aktualisierungen starten.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **Watchtower** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** der Integration:

- **Adresse von Watchtower**: die Adresse des Rechners, auf dem Watchtower läuft, mit Port, z. B. `http://192.168.1.10:8080`. Verwenden Sie die Netzwerkadresse des Rechners, nicht `localhost`: Die Integration läuft in ihrem eigenen Container.
- **API-Token**: der Wert von `WATCHTOWER_HTTP_API_TOKEN`.
- **Aktualisierungsintervall**: wie oft die Werte gelesen werden, in Sekunden (standardmäßig 5 Minuten, mindestens 1 Minute).

Speichern Sie und klicken Sie dann auf **Verbindung testen**: Die Meldung zeigt die beim letzten Durchlauf geprüften Container oder was nicht stimmt (Adresse, Token, deaktivierte API). Der Knopf **Container jetzt aktualisieren** startet sofort eine Aktualisierung, für alle Container oder nur für die aufgeführten Images (`nginx, redis`). Er wartet bis zu 100 Sekunden auf Watchtower; eine längere Aktualisierung läuft im Hintergrund weiter.

## Gerät

Fügen Sie unter **Entdecken** das Gerät **Watchtower** hinzu. Seine Funktionen folgen den Werten von Watchtower, mit Verlauf:

- beim letzten Durchlauf geprüfte, aktualisierte und fehlgeschlagene Container;
- Durchläufe seit dem Start von Watchtower und übersprungene Durchläufe (ein Durchlauf lief noch).

## Szenen und Dashboards

**Szenenauslöser**

- **Watchtower-Durchlauf beendet**: Watchtower hat die Container geprüft. Filter nach Ergebnis (nichts zu aktualisieren, Container aktualisiert, Aktualisierungen fehlgeschlagen). Variablen: Ergebnis, geprüfte, aktualisierte und fehlgeschlagene Container. Beispiel: eine Nachricht senden, wenn eine Aktualisierung fehlgeschlagen ist.
- **Watchtower online / offline**: Watchtower antwortet nicht mehr oder wieder. Filter nach Status. Variablen: Status und, wenn offline, der Grund (`unreachable`, `unauthorized`, `timeout`…).

**Szenenaktionen**

- **Container aktualisieren**: bittet Watchtower, jetzt zu aktualisieren, alle Container oder die aufgeführten Images. Ausgaben: Aktualisierung beendet (ja/nein: nein, wenn Watchtower nach 100 Sekunden noch arbeitet), geprüfte, aktualisierte und fehlgeschlagene Container. Der von einer Szene gestartete Durchlauf löst „Durchlauf beendet“ nicht aus: Eine Szene kann keine Schleife bilden.
- **Watchtower-Status lesen**: liest die Werte jetzt für die nächsten Aktionen der Szene. Ausgaben: Watchtower online, beim letzten Durchlauf geprüfte, aktualisierte und fehlgeschlagene Container, Durchläufe seit dem Start.

**Dashboard-Widget**

Das Widget **Watchtower** zeigt die Werte des letzten Durchlaufs, die Verbindung, das Ergebnis des letzten Durchlaufs, die Durchlaufzähler und einen Knopf **Jetzt aktualisieren** (mit Bestätigung).

## Gut zu wissen

- Watchtower liefert nur die Werte seines **letzten** Durchlaufs, nicht die Namen der Container. Finden zwischen zwei Abfragen mehrere Durchläufe statt, sieht Gladys den letzten.
- Wenn Watchtower neu startet, beginnen seine Zähler wieder bei null: Dafür wird kein Ereignis ausgelöst.
- Watchtower führt eine Aktualisierung nach der anderen aus: Eine Aktualisierung aller Container, die während einer anderen angefordert wird, überspringt Watchtower.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Forum der Gladys-Community](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/prohand/gladys-watchtower/issues).
