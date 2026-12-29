import type { FromWorker, ToWorker } from './messages.ts';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const status = $('status');
const progress = $<HTMLProgressElement>('progress');
const input = $<HTMLTextAreaElement>('input');
const output = $<HTMLTextAreaElement>('output');
const bare = $<HTMLInputElement>('bare');
const copy = $<HTMLButtonElement>('copy');
const summary = $('summary');
const results = $<HTMLTableSectionElement>('results');

const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
const send = (message: ToWorker) => worker.postMessage(message);

let ready = false;
let lastId = 0;
let timer: number | undefined;

function convert() {
  if (ready) send({ type: 'replace', id: ++lastId, text: input.value, bare: bare.checked });
}

function show({ text, count, ambiguous }: Extract<FromWorker, { type: 'replaced' }>) {
  output.value = text;
  let message = input.value ? `${count} replaced` : '';
  if (ambiguous.length) message += `, ${ambiguous.length} with several possible strings (first one used):`;
  summary.textContent = message;
  results.replaceChildren(
    ...ambiguous.map(({ token, strings }) => {
      const row = document.createElement('tr');
      row.insertCell().textContent = token;
      row.insertCell().textContent = strings.join('\n');
      return row;
    }),
  );
}

worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
  switch (data.type) {
    case 'status':
      status.textContent = data.text;
      if (data.progress === undefined) progress.removeAttribute('value');
      else progress.value = data.progress;
      break;
    case 'ready':
      ready = true;
      progress.hidden = true;
      status.textContent = `${data.count.toLocaleString('en')} hashes loaded, ${(data.memory / 1e6).toFixed(0)} MB in memory${data.offline ? ' (offline copy)' : ''}`;
      convert();
      break;
    case 'error':
      progress.hidden = true;
      status.textContent = data.text;
      status.classList.add('error');
      break;
    case 'replaced':
      if (data.id === lastId) show(data);
      break;
  }
};
worker.onerror = () => {
  progress.hidden = true;
  status.textContent = 'The index could not be loaded';
  status.classList.add('error');
};

input.addEventListener('input', () => {
  clearTimeout(timer);
  timer = window.setTimeout(convert, 200);
});
bare.addEventListener('change', convert);
copy.addEventListener('click', () => void navigator.clipboard.writeText(output.value));

// ask the browser not to evict the saved index when disk space is low
void navigator.storage?.persist?.();
send({ type: 'load', baseUrl: document.baseURI });
