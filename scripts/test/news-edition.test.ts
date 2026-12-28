import { describe, expect, it } from 'vitest';
import { TARGET_SHARE, TOPICS, validateEdition, validateIndex, type Topic } from '../news/validate-edition.ts';

const SOURCE = 'Deutschlandfunk, 8. Dezember 2026 https://www.deutschlandfunk.de/artikel-100.html';

/** Eine gültige Ausgabe mit `n` Fragen, verteilt wie der Sollanteil. */
function edition(n = 50, change: (q: Record<string, unknown>[]) => void = () => {}) {
  const topics: Topic[] = [];
  for (const t of TOPICS) for (let i = 0; i < Math.round(TARGET_SHARE[t] * n); i++) topics.push(t);
  while (topics.length < n) topics.push('politik');
  const questions = topics.slice(0, n).map((topic, i) => ({
    category: 'aktuelles',
    topic,
    text: `Was geschah im Dezember 2026 bei Ereignis ${i}?`,
    correct: 'Richtig',
    wrong: ['Falsch eins', 'Falsch zwei', 'Falsch drei'],
    source: SOURCE,
  }));
  change(questions);
  return { edition: '2026-12-07', language: 'de', questions };
}
const errorsOf = (content: unknown, file = '2026-12-07.json') => validateEdition(file, content).errors;

describe('Wochenausgabe prüfen', () => {
  it('nimmt eine gültige Ausgabe an', () => {
    const r = validateEdition('2026-12-07.json', edition());
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('verlangt Dateiname, Datum und Sprache im Einklang', () => {
    expect(errorsOf(edition(), 'ausgabe.json')[0]).toMatch(/YYYY-MM-DD/);
    expect(errorsOf(edition(), '2026-12-14.json')).toContain('"edition" muss 2026-12-14 sein');
    expect(errorsOf({ ...edition(), language: 'en' })).toContain('"language" muss "de" sein');
    expect(errorsOf(edition(), '2026-02-30.json').some((e) => /kein Datum/.test(e))).toBe(true);
  });

  it('warnt, wenn die Ausgabe nicht auf einen Montag fällt', () => {
    expect(validateEdition('2026-12-08.json', { ...edition(), edition: '2026-12-08' }).warnings).toContain('2026-12-08 ist kein Montag');
  });

  it('prüft die Zahl der Fragen', () => {
    expect(errorsOf(edition(9)).some((e) => /9 Fragen/.test(e))).toBe(true);
    expect(errorsOf(edition(121)).some((e) => /121 Fragen/.test(e))).toBe(true);
  });

  it('nimmt eine kleine Ausgabe an und warnt nur', () => {
    const r = validateEdition('2026-12-07.json', edition(20));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toContain('Nur 20 Fragen; angestrebt sind mindestens 45');
  });

  it('lehnt Fragen ab, die der Server nicht annähme', () => {
    const e = errorsOf(edition(50, (q) => {
      q[0]!.category = 'sport';
      q[1]!.text = 'Zu kurz';
      q[2]!.wrong = ['a', 'b'];
      q[3]!.correct = 'Falsch eins';
      q[4]!.text = q[5]!.text;
    }));
    expect(e).toEqual(
      expect.arrayContaining([
        '#1: "category" muss "aktuelles" sein',
        '#2: Die Frage muss 10 bis 300 Zeichen lang sein',
        '#3: Es werden genau 3 falsche Antworten benötigt',
        '#4: Die vier Antworten müssen verschieden sein',
        '#6: Doppelte Frage',
      ]),
    );
  });

  it('lässt nur erlaubte Quellen im vorgegebenen Format zu', () => {
    const e = errorsOf(edition(50, (q) => {
      q[0]!.source = 'Spiegel, 8. Dezember 2026 https://www.spiegel.de/a';
      q[1]!.source = 'https://www.deutschlandfunk.de/a';
      q[2]!.source = 'Deutschlandfunk, 8. Dezember 2026 http://www.deutschlandfunk.de/a';
      q[3]!.source = 'Promiflash, 9. Dezember 2026 https://www.promiflash.de/a';
      q[4]!.source = 'Deutschlandfunk, 8. Dezember 2026 https://deutschlandfunk.de.evil.example/a';
      q[5]!.source = 'Sport1, 7. Dezember 2026 https://www.sport1.de/news/a';
      q[6]!.source = 'Destatis, 7. Dezember 2026 https://www.destatis.de/a';
    }));
    expect(e.filter((x) => /Quelle|source/.test(x))).toEqual([
      '#1: Quelle spiegel.de steht nicht auf der Liste erlaubter Quellen',
      '#2: "source" muss „Name, 8. Dezember 2026 https://…“ lauten',
      '#3: "source" muss „Name, 8. Dezember 2026 https://…“ lauten',
      '#5: Quelle deutschlandfunk.de.evil.example steht nicht auf der Liste erlaubter Quellen',
    ]);
  });

  it('prüft das Alter der Quelle', () => {
    const r = validateEdition('2026-12-07.json', edition(50, (q) => {
      q[0]!.source = 'Deutschlandfunk, 1. Oktober 2026 https://www.deutschlandfunk.de/a';
      q[1]!.source = 'Deutschlandfunk, 20. Dezember 2026 https://www.deutschlandfunk.de/a';
    }));
    expect(r.warnings).toContain('#1: Quelle älter als 14 Tage');
    expect(r.errors).toContain('#2: Das Datum der Quelle liegt nach der Ausgabe');
  });

  it('warnt bei schiefer Themenverteilung, ohne die Ausgabe abzulehnen', () => {
    const r = validateEdition('2026-12-07.json', edition(50, (q) => q.forEach((x) => (x.topic = 'politik'))));
    expect(r.warnings.some((x) => /Thema unterhaltung: 0 von 50/.test(x))).toBe(true);
    expect(r.errors).toEqual([]);
    expect(errorsOf(edition(50, (q) => (q[0]!.topic = 'kochen')))).toContain('#1: "topic" muss eines von politik, wirtschaft, sport, wissen, unterhaltung sein');
  });

  it('warnt vor heiklen Stichwörtern, ohne die Ausgabe abzulehnen', () => {
    const r = validateEdition('2026-12-07.json', edition(50, (q) => (q[0]!.text = 'Gegen wen gibt es im Dezember 2026 Ermittlungen?')));
    expect(r.warnings).toContain('#1: Heikles Stichwort: Gossip-Regeln prüfen');
    expect(r.errors).toEqual([]);
  });

  it('warnt bei Rückblick-Fragen, ohne die Ausgabe abzulehnen', () => {
    const e = edition();
    e.questions[0]!.text = 'Wie oft gewann sie in den 1960er- und 70er-Jahren in Wimbledon?';
    e.questions[1]!.text = 'Welcher Song hält seit 1942 den Verkaufsrekord?';
    e.questions[2]!.text = 'Welchen Wert aus dem Jahr 2025 übertraf der Export im Dezember 2026?';
    const r = validateEdition('2026-12-07.json', e);
    expect(r.errors).toEqual([]);
    expect(r.warnings.filter((w) => w.includes('Rückblick')).map((w) => w.slice(0, 2))).toEqual(['#1', '#2']);
  });

  it('verlangt den Eintrag im Index', () => {
    expect(validateIndex('2026-12-07.json', { files: ['2026-12-07.json'] })).toEqual([]);
    expect(validateIndex('2026-12-07.json', { files: [] })).toEqual(['index.json nennt 2026-12-07.json nicht']);
    expect(validateIndex('2026-12-07.json', {})).toEqual(['index.json: "files" fehlt']);
  });
});
