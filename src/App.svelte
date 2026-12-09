<script>
  import { onDestroy } from 'svelte';
  import { events, syncError, act } from './lib/sync.js';
  import { fold, ago } from './lib/log.js';

  let now = $state(Date.now());
  const timer = setInterval(() => (now = Date.now()), 60_000);
  onDestroy(() => clearInterval(timer));

  const state = $derived(fold($events));
  const when = (ts) => new Date(ts).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const tap = (kind) => { act({ type: 'tap', kind }); now = Date.now(); };
  const undo = () => state.last && confirm('Undo the last tap?') && act({ type: 'undo', target: state.last });
  let copied = $state(false);
  const copy = async () => { await navigator.clipboard.writeText(location.href); copied = true; setTimeout(() => (copied = false), 2000); };
</script>

<main>
  {#each [['vape', 'Since last vape', 'Vaped now'], ['gum', 'Since last gum', 'Gum now']] as [kind, label, button]}
    <section class="card">
      <h2>{label}</h2>
      {#if state[kind] === null}
        <p class="streak">No {kind} logged</p>
      {:else}
        <p class="streak">{ago(Math.max(0, now - state[kind]))}</p>
        <p class="muted">Last: {when(state[kind])}</p>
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
