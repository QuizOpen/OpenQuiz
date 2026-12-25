import { beforeEach, describe, expect, it } from 'vitest';
import { GAME_CONFIG, type GameState } from '@openquiz/core';
import {
  chooseCategory,
  createFriendGame,
  getRoundReview,
  joinFriendGame,
  startQuestion,
  submitAnswer,
  type GameDeps,
} from '../src/games';
import {
  adminEditQuestion,
  adminListQuestions,
  decideContribution,
  importQuestions,
  inspectWebp,
  listCategories,
  proposeCorrection,
  reportQuestion,
  submitQuestion,
  validateAlt,
  type ImportFile,
  type ImportImage,
  type QuestionDeps,
} from '../src/questions';
import { adminQuestionStats } from '../src/stats';
import { CATEGORY_IDS, createTestEnv, makeAccount, makeUser, seedQuestions, type TestEnv } from './helpers';

const PICTURES = 'bilderraetsel';
const TYPES = ['image', 'text'];
const TEXT = 'Welches Land hat diese Flagge?';
const COUNTRIES = ['Frankreich', 'Italien', 'Irland', 'Belgien'];

let env: TestEnv;
let deps: GameDeps;
let questions: QuestionDeps;

const fileName = (n: number) => `${String(n).padStart(32, '0')}.webp`;

const picture = (n: number, extra: Partial<ImportImage> = {}): ImportImage => ({
  file: fileName(n),
  alt: 'Drei senkrechte Streifen',
  width: 640,
  height: 427,
  license: 'CC BY-SA 4.0',
  author: 'A. Muster',
  title: `Flag of ${n}`,
  sourceUrl: `https://commons.wikimedia.org/wiki/File:${n}`,
  modified: true,
  ...extra,
});

const flags = (images: ImportImage[], language = 'de'): ImportFile => ({
  language,
  source: 'Test',
  license: 'CC BY-SA 4.0',
  questions: images.map((image) => ({ category: PICTURES, text: TEXT, correct: COUNTRIES[0]!, wrong: COUNTRIES.slice(1), image })),
});

const importFlags = (file: ImportFile) => importQuestions(deps.db, file, { status: 'approved' });

beforeEach(async () => {
  env = await createTestEnv();
  deps = env.services.games;
  questions = { db: env.deps.db, now: env.deps.now };
  await seedQuestions(deps.db, 8, CATEGORY_IDS.slice(0, 3));
  await deps.db.query("INSERT INTO categories (id, name, position, question_type) VALUES ($1, 'Bilderrätsel', 99, 'image')", [PICTURES]);
});

const imageQuestionIds = async () =>
  (await deps.db.query<{ id: string }>('SELECT id FROM questions WHERE category_id = $1 ORDER BY id', [PICTURES])).rows.map((r) => r.id);

describe('Import', () => {
  it('hält Fragen mit gleichem Text, aber anderem Bild für verschieden', async () => {
    expect(await importFlags(flags([picture(1), picture(2)]))).toMatchObject({ imported: 2, duplicates: 0, invalid: [] });
    expect(await importFlags(flags([picture(1), picture(3)]))).toMatchObject({ imported: 1, duplicates: 1 });
  });

  it('teilt ein Bild zwischen den Sprachen', async () => {
    await importFlags(flags([picture(1)]));
    await importFlags(flags([picture(1, { alt: 'Three vertical stripes' })], 'en'));
    expect((await deps.db.query('SELECT file FROM images')).rows).toHaveLength(1);
    expect((await deps.db.query('SELECT image_alt FROM question_versions WHERE image IS NOT NULL')).rows).toHaveLength(2);
  });

  it.each([
    ['einen sprechenden Dateinamen', { file: 'flag-of-france.webp' }],
    ['eine Lizenz ohne kommerzielle Nutzung', { license: 'CC BY-NC 4.0' }],
    ['keinen Urheber trotz Nennungspflicht', { author: undefined }],
    ['keine Maße', { width: 0 }],
    ['eine Quelle, die keine Adresse ist', { sourceUrl: 'javascript:alert(1)' }],
    ['einen Alternativtext mit der Lösung', { alt: 'Die Flagge von Frankreich.' }],
    ['keinen Alternativtext', { alt: '' }],
    ['einen Startpunkt außerhalb des Bilds', { focus: [0.5, 1.2] }],
  ])('lehnt %s ab', async (_what, extra) => {
    const result = await importFlags(flags([picture(1, extra as Partial<ImportImage>)]));
    expect(result).toMatchObject({ imported: 0, invalid: [{ index: 0 }] });
  });

  it('nimmt Bilder nur in Bilderkategorien und dort keine Frage ohne', async () => {
    const file = flags([picture(1)]);
    file.questions[0]!.category = CATEGORY_IDS[0]!;
    file.questions.push({ category: PICTURES, text: 'Wie viele Sterne hat die Flagge?', correct: '1', wrong: ['2', '3', '4'] });
    expect(await importFlags(file)).toMatchObject({ imported: 0, invalid: [{ index: 0 }, { index: 1 }] });
  });

  it('prüft den Alternativtext nur auf ganze Wörter', () => {
    expect(validateAlt('Somalische Landschaft mit Mali-Antilope', 'Somalia')).toContain('Somalische');
    expect(() => validateAlt('Karte von Mali', 'Mali')).toThrow();
    expect(validateAlt('Umriss eines Landes (C++)', 'C#')).toContain('Umriss');
  });
});

/** Partie, in deren erster Runde die Bildkategorie gewählt ist. */
async function pictureGame(): Promise<{ gameId: string; player: string; opponent: string }> {
  await importFlags(flags([1, 2, 3].map((n) => picture(n))));
  const [inviter, player] = [await makeAccount(deps.db), await makeAccount(deps.db)];
  await deps.db.query('UPDATE accounts SET question_types = $2 WHERE id IN ($1, $3)', [inviter, TYPES, player]);
  const { inviteCode } = await createFriendGame(deps, inviter);
  const { gameId } = await joinFriendGame(deps, inviteCode, player);
  await deps.db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices}', $2::jsonb) WHERE id = $1`, [
    gameId,
    JSON.stringify([PICTURES, CATEGORY_IDS[0], CATEGORY_IDS[1]]),
  ]);
  await chooseCategory(deps, gameId, player, PICTURES, TYPES);
  return { gameId, player, opponent: inviter };
}

describe('Im Spiel', () => {
  it('nennt während der Frage weder Titel noch Quelle, danach alles', async () => {
    const { gameId, player } = await pictureGame();
    const question = await startQuestion(deps, gameId, player, TYPES);
    expect(question.image).toEqual({
      file: expect.stringMatching(/^0{31}[123]\.webp$/),
      alt: 'Drei senkrechte Streifen',
      width: 640,
      height: 427,
      focus: null,
      credit: { author: 'A. Muster', license: 'CC BY-SA 4.0' },
    });
    expect(question.duel).toBeNull();
    expect(JSON.stringify(question)).not.toMatch(/Flag of|commons/);

    const outcome = await submitAnswer(deps, gameId, player, 0);
    expect(outcome.imageCredit).toEqual({
      author: 'A. Muster',
      license: 'CC BY-SA 4.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      title: expect.stringMatching(/^Flag of /),
      sourceUrl: expect.stringContaining('commons.wikimedia.org'),
      modified: true,
    });
  });

  it('liefert eine Zoomfrage mit ihrem Startpunkt aus', async () => {
    await deps.db.query("UPDATE categories SET question_type = 'zoom' WHERE id = $1", [PICTURES]);
    await importFlags(flags([1, 2, 3].map((n) => picture(n, { focus: [0.25, 0.75] }))));
    const [a, b] = [await makeAccount(deps.db), await makeAccount(deps.db)];
    await deps.db.query('UPDATE accounts SET question_types = $3 WHERE id IN ($1, $2)', [a, b, ['text', 'zoom']]);
    const { inviteCode } = await createFriendGame(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    await deps.db.query(`UPDATE games SET state = jsonb_set(state, '{rounds,0,categoryChoices}', $2::jsonb) WHERE id = $1`, [
      gameId,
      JSON.stringify([PICTURES, CATEGORY_IDS[0], CATEGORY_IDS[1]]),
    ]);
    await chooseCategory(deps, gameId, b, PICTURES, ['text', 'zoom']);
    const question = await startQuestion(deps, gameId, b, ['text', 'zoom']);
    expect(question.duel).toBe('zoom');
    expect(question.image).toMatchObject({ focus: { x: 0.25, y: 0.75 } });
    expect(JSON.stringify(question)).not.toMatch(/Flag of|commons/);
  });

  it('verschweigt bei gemeinfreien Bildern auch den Urheber bis zur Antwort', async () => {
    await importFlags(flags([1, 2, 3].map((n) => picture(n, { license: 'PD', author: 'Claude Monet' }))));
    const { gameId, player } = await pictureGame();
    await deps.db.query("UPDATE images SET license = 'PD', author = 'Claude Monet'");
    const question = await startQuestion(deps, gameId, player, TYPES);
    expect(question.image!.credit).toBeNull();
    expect(JSON.stringify(question)).not.toContain('Monet');
  });

  it('zeigt Bild und Angaben im Rückblick, und die Frage lässt sich melden', async () => {
    const { gameId, player } = await pictureGame();
    for (let i = 0; i < GAME_CONFIG.questionsPerRound; i++) {
      await startQuestion(deps, gameId, player, TYPES);
      await submitAnswer(deps, gameId, player, 0);
    }
    const review = await getRoundReview(deps, gameId, player, 0);
    expect(review.map((q) => q.image?.credit.sourceUrl)).toEqual(review.map(() => expect.stringContaining('commons')));
    await expect(reportQuestion(questions, player, review[0]!.questionId, 'unclear')).resolves.toEqual({ locked: false });
  });

  it('gibt einer Textfrage kein Bild', async () => {
    const [a, b] = [await makeAccount(deps.db), await makeAccount(deps.db)];
    const { inviteCode } = await createFriendGame(deps, a);
    const { gameId } = await joinFriendGame(deps, inviteCode, b);
    const state = (await deps.db.query('SELECT state FROM games WHERE id = $1', [gameId])).rows[0]!.state as GameState;
    await chooseCategory(deps, gameId, b, state.rounds[0]!.categoryChoices[0]!);
    expect((await startQuestion(deps, gameId, b)).image).toBeNull();
    expect((await submitAnswer(deps, gameId, b, 0)).imageCredit).toBeNull();
  });
});

describe('Pflege', () => {
  const change = async (id: string, extra: { imageAlt?: string; categoryId?: string; correctIndex?: number } = {}) => {
    const { questions: list } = await adminListQuestions(questions, await makeUser(deps.db, 'admin'), { limit: 200 });
    const { content } = list.find((q) => q.id === id)!;
    return { text: 'Zu welchem Land gehört diese Flagge?', answers: content.answers, correctIndex: content.correctIndex, ...extra };
  };

  beforeEach(async () => {
    await importFlags(flags([picture(1)]));
  });

  it('behält bei einer Korrektur das Bild und übernimmt den neuen Alternativtext', async () => {
    const [id] = await imageQuestionIds();
    const author = await makeUser(deps.db, 'author');
    const { contributionId } = await proposeCorrection(questions, author, id!, await change(id!, { imageAlt: 'Blau, Weiß und Rot' }));
    await decideContribution(questions, await makeUser(deps.db, 'reviewer'), contributionId, 'accept');
    const admin = await makeUser(deps.db, 'admin');
    const { questions: list } = await adminListQuestions(questions, admin, { categoryId: PICTURES });
    expect(list[0]!.content.image).toMatchObject({ file: fileName(1), alt: 'Blau, Weiß und Rot' });
  });

  it('nimmt eine Korrektur nur am Alternativtext an', async () => {
    const [id] = await imageQuestionIds();
    const admin = await makeUser(deps.db, 'admin');
    const { questions: list } = await adminListQuestions(questions, admin, { categoryId: PICTURES });
    const { text, answers, correctIndex, source } = list[0]!.content;
    const same = { text, answers, correctIndex, source };
    const author = await makeUser(deps.db, 'author');
    await expect(proposeCorrection(questions, author, id!, same)).rejects.toMatchObject({ code: 'invalid_input' });
    await expect(proposeCorrection(questions, author, id!, { ...same, imageAlt: 'Blau, Weiß und Rot' })).resolves.toHaveProperty('contributionId');
  });

  it('lässt keine Korrektur zu, nach der der Alternativtext die Lösung nennt', async () => {
    const [id] = await imageQuestionIds();
    const admin = await makeUser(deps.db, 'admin');
    await expect(adminEditQuestion(questions, admin, id!, await change(id!, { imageAlt: `Flagge: ${COUNTRIES.join(', ')}` }))).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('verschiebt eine Frage nicht zwischen Text und Bild', async () => {
    const [id] = await imageQuestionIds();
    const admin = await makeUser(deps.db, 'admin');
    await expect(adminEditQuestion(questions, admin, id!, await change(id!, { categoryId: CATEGORY_IDS[0] }))).rejects.toMatchObject({ code: 'invalid_input' });
    const textId = (await deps.db.query<{ id: string }>('SELECT id FROM questions WHERE category_id = $1 LIMIT 1', [CATEGORY_IDS[0]])).rows[0]!.id;
    await expect(
      adminEditQuestion(questions, admin, textId, { text: 'Passt diese Frage zu einem Bild?', answers: ['A', 'B', 'C', 'D'], correctIndex: 0, categoryId: PICTURES }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('nimmt von Spielern keine Frage in einer Bilderkategorie an', async () => {
    const author = await makeUser(deps.db, 'author');
    await expect(
      submitQuestion(questions, author, PICTURES, { text: 'Welche Farbe hat der Himmel?', answers: ['Blau', 'Rot', 'Gelb', 'Grün'], correctIndex: 0 }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('nennt je Kategorie den Fragetyp und zeigt das Bild in der Statistik', async () => {
    const { gameId, player } = await pictureGame();
    await startQuestion(deps, gameId, player, TYPES);
    await submitAnswer(deps, gameId, player, 0);
    expect(await listCategories(questions)).toContainEqual({ id: PICTURES, name: 'Bilderrätsel', questionType: 'image' });
    const admin = await makeUser(deps.db, 'admin');
    const { questions: rows } = await adminQuestionStats(questions, admin, { categoryId: PICTURES, includeFew: true });
    expect(rows[0]!.image).toMatchObject({ file: expect.stringMatching(/^0{31}[123]\.webp$/) });
  });
});

describe('WebP prüfen', () => {
  /** Minimale Datei aus den genannten Blöcken. */
  const webp = (...chunks: [string, Buffer][]) => {
    const body = Buffer.concat(
      chunks.flatMap(([type, data]) => {
        const head = Buffer.alloc(8);
        head.write(type, 'latin1');
        head.writeUInt32LE(data.length, 4);
        return [head, data, Buffer.alloc(data.length % 2)];
      }),
    );
    const riff = Buffer.from('RIFF\0\0\0\0WEBP', 'latin1');
    riff.writeUInt32LE(body.length + 4, 4);
    return Buffer.concat([riff, body]);
  };
  const lossy = Buffer.alloc(10);
  lossy.writeUInt16LE(640, 6);
  lossy.writeUInt16LE(427, 8);
  const extended = Buffer.alloc(10);
  extended.writeUIntLE(799, 4, 3);
  extended.writeUIntLE(599, 7, 3);
  const lossless = Buffer.alloc(5);
  lossless.writeUInt32LE((320 - 1) | ((200 - 1) << 14), 1);

  it('liest die Maße aller drei Formen', () => {
    expect(inspectWebp(webp(['VP8 ', lossy]))).toEqual({ width: 640, height: 427, hasMetadata: false });
    expect(inspectWebp(webp(['VP8L', lossless]))).toEqual({ width: 320, height: 200, hasMetadata: false });
    expect(inspectWebp(webp(['VP8X', extended], ['VP8 ', lossy]))).toEqual({ width: 800, height: 600, hasMetadata: false });
  });

  it.each(['EXIF', 'XMP '])('findet einen %s-Block, auch hinter einem Block ungerader Länge', (type) => {
    expect(inspectWebp(webp(['VP8X', extended], ['ICCP', Buffer.alloc(3)], [type, Buffer.from('Titel')]))).toMatchObject({ hasMetadata: true });
  });

  it('erkennt, was keine WebP-Datei ist', () => {
    expect(inspectWebp(Buffer.from('\x89PNG\r\n\x1a\n0000000000000000', 'latin1'))).toBeNull();
  });
});
