<script lang="ts">
  import { onMount } from 'svelte';
  import { APP_MODE } from '#lib/api.ts';
  import { i18n, t } from '#lib/i18n.svelte.ts';
  import { operator } from '#lib/operator.svelte.ts';

  onMount(() => operator.load());
</script>

{#if operator.data}
{@const op = operator.data}
<div class="card legal">
  {#if i18n.lang === 'de'}
    <h1>Impressum</h1>

    <h2>Angaben gemäß § 5 DDG</h2>
    <p>
      {op.name}<br />
      {op.street}<br />
      {op.city}{#if op.country}<br />
      {op.country}{/if}
    </p>

    <h2>Kontakt</h2>
    <p>E-Mail: <a href="mailto:{op.email}">{op.email}</a></p>

    <h2>Quellen und Lizenzen</h2>
    <p>
      Der Quellcode von OpenQuiz steht unter der <a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener">AGPL-3.0-oder-später</a>.
      Die Fragen sind unter <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de" rel="noopener">CC BY-SA 4.0</a> lizenziert,
      soweit die Quellen nichts anderes vorgeben. Der Fragenkatalog besteht aus eigenen Fragen, Beiträgen der Spieler und Fragen aus
      freien Sammlungen:
    </p>
    <ul>
      <li><a href="https://opentdb.com" rel="noopener">Open Trivia Database</a> (CC BY-SA 4.0)</li>
      <li><a href="https://github.com/Pluxia-GmbH/learnclash-open-trivia" rel="noopener">LearnClash Open Trivia</a> (CC BY 4.0)</li>
      <li><a href="https://www.wikidata.org" rel="noopener">Wikidata</a> (CC0 1.0)</li>
      <li><a href="https://github.com/uberspot/OpenTriviaQA" rel="noopener">OpenTriviaQA</a></li>
      <li><a href="https://github.com/nicoruti/quizfragen" rel="noopener">nicoruti/quizfragen</a></li>
    </ul>
    <p>Bilder zu Fragen haben eigene Lizenzen. Urheber, Lizenz und Quelle stehen bei der Frage.</p>
    <p>Die Symbole der Kategorien stammen aus <a href="https://tabler.io/icons" rel="noopener">Tabler Icons</a> (MIT-Lizenz).</p>
    <p>
      Die Software nutzt Open-Source-Komponenten Dritter. Ihre Namen, Lizenzen und Lizenztexte stehen in der
      <a href="/licenses.txt" data-sveltekit-reload>Liste der Open-Source-Lizenzen</a>{#if APP_MODE}
      und die <a href="/android-licenses.txt" data-sveltekit-reload>Lizenzen der Android-Bibliotheken</a>{/if}.
    </p>

    <h2>Fragen und Beiträge der Nutzer</h2>
    <p>
      Fragen können von Spielern eingereicht werden und werden vor der Freigabe von anderen Spielern geprüft. Wer eine Frage für falsch
      oder rechtsverletzend hält, meldet sie im Spiel oder schreibt an die oben genannte E-Mail-Adresse; wir prüfen sie dann zeitnah.
    </p>

    <p><a href="/datenschutz">Datenschutzerklärung</a></p>
  {:else}
    <h1>Legal notice</h1>

    <h2>Information pursuant to § 5 DDG (German Digital Services Act)</h2>
    <p>
      {op.name}<br />
      {op.street}<br />
      {op.city}{#if op.country}<br />
      {op.country}{/if}
    </p>

    <h2>Contact</h2>
    <p>Email: <a href="mailto:{op.email}">{op.email}</a></p>

    <h2>Sources and licences</h2>
    <p>
      The source code of OpenQuiz is licensed under the <a href="https://www.gnu.org/licenses/agpl-3.0.html" rel="noopener">AGPL-3.0-or-later</a>.
      The questions are licensed under <a href="https://creativecommons.org/licenses/by-sa/4.0/" rel="noopener">CC BY-SA 4.0</a> unless their
      sources state otherwise. The question catalogue consists of our own questions, contributions by players and questions from open collections:
    </p>
    <ul>
      <li><a href="https://opentdb.com" rel="noopener">Open Trivia Database</a> (CC BY-SA 4.0)</li>
      <li><a href="https://github.com/Pluxia-GmbH/learnclash-open-trivia" rel="noopener">LearnClash Open Trivia</a> (CC BY 4.0)</li>
      <li><a href="https://www.wikidata.org" rel="noopener">Wikidata</a> (CC0 1.0)</li>
      <li><a href="https://github.com/uberspot/OpenTriviaQA" rel="noopener">OpenTriviaQA</a></li>
      <li><a href="https://github.com/nicoruti/quizfragen" rel="noopener">nicoruti/quizfragen</a></li>
    </ul>
    <p>Images used in questions have their own licences. Author, licence and source are shown with the question.</p>
    <p>The category icons are from <a href="https://tabler.io/icons" rel="noopener">Tabler Icons</a> (MIT licence).</p>
    <p>
      The software uses third-party open-source components. Their names, licences and licence texts are in the
      <a href="/licenses.txt" data-sveltekit-reload>list of open-source licences</a>{#if APP_MODE}
      and the <a href="/android-licenses.txt" data-sveltekit-reload>licences of the Android libraries</a>{/if}.
    </p>

    <h2>Questions and contributions by users</h2>
    <p>
      Players can submit questions, which other players review before they go live. If you believe a question is wrong or infringes
      rights, report it in the game or write to the email address above; we will look into it promptly.
    </p>

    <p><a href="/datenschutz">Privacy policy</a></p>
  {/if}
</div>
{:else}
  <div class="card">
    <p class="muted">
      {#if operator.status === 'ready'}{t('legal.notConfigured')}{:else if operator.status === 'error'}{operator.error}{:else}{t('common.loading')}{/if}
    </p>
  </div>
{/if}

<style>
  .legal :global(h2) { margin-top: 1.25rem; }
  .legal ul { margin: 0 0 .75rem; padding-left: 1.25rem; }
</style>
