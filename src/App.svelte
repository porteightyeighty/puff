<script>
  import { onDestroy } from 'svelte';
  import { events, syncError, act } from './lib/sync.js';
  import { fold, daysSince } from './lib/log.js';

  let now = $state(Date.now());
  const timer = setInterval(() => (now = Date.now()), 60_000);
  onDestroy(() => clearInterval(timer));

  const state = $derived(fold($events));
  const day = (ts) => ['Today', 'Yesterday'][daysSince(ts, now)] ?? new Date(ts).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
  const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  const tap = (kind) => { act({ type: 'tap', kind }); now = Date.now(); };
  const undo = () => state.last && confirm('Undo the last tap?') && act({ type: 'undo', target: state.last });
  let copied = $state(false);
  const copy = async () => { await navigator.clipboard.writeText(location.href); copied = true; setTimeout(() => (copied = false), 2000); };
</script>

<main>
  {#each [['vape', 'Vape', 'Vaped', 'Vaped today'], ['gum', 'Gum', 'Had gum', 'Gum today']] as [kind, label, did, button]}
    {@const n = state[kind] === null ? null : daysSince(state[kind], now)}
    <section class="card">
      <h2>{label}</h2>
      <p class="today" class:yes={n === 0}>{n === 0 ? `${did} today` : `No ${kind} today`}</p>
      {#if n === null}
        <p class="muted">Nothing logged yet</p>
      {:else}
        <p class="muted">Streak: {days(n)} · Last: {day(state[kind])}</p>
      {/if}
      <button class="big" onclick={() => tap(kind)}>{button}</button>
    </section>
  {/each}

  <div class="row">
    <button onclick={undo} disabled={!state.last}>Undo last</button>
    <button onclick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
  </div>
  {#if $syncError}<p class="muted center">Offline – will sync</p>{/if}
</main>
