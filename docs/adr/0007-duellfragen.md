# Duellfragen werden erst gewertet, wenn beide geantwortet haben

Bei Schätz- und Zoomfragen bekommt den Punkt, wer näher dran oder schneller ist. Weil die **Spieler** nacheinander antworten, steht er erst mit der zweiten Antwort fest; bis dahin ist er „offen“. Bisher galt überall: Mit jeder Antwort steht fest, ob sie zählt.

Beim Zoom misst der Client die Antwortzeit, damit das Netz nicht mitzählt. Weil sich eine gemeldete Zeit fälschen lässt, nimmt der Server sie nur an, wenn sie nicht über seiner eigenen Messung liegt und höchstens 2 s darunter. Sonst wäre das eine Lücke, die über jede **Partie** auf das **Elo** wirkt.

## Considered Options

- **Schätzen mit Toleranz** (etwa ±10 % gilt als richtig): verworfen, obwohl das Ergebnis sofort feststünde und Statistik und Wertung unverändert blieben. Das Duell „wer ist näher dran“ macht den Reiz aus.
- **Zeit nur auf dem Server messen**: verworfen, weil bei knappen Zoomfragen das langsamere Netz verliert.
- **Zeit des Clients ungeprüft übernehmen**: verworfen, weil eine selbst gebaute Anfrage jedes Duell gewänne.
