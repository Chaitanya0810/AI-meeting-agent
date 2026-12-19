import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const root = new URL('../../', import.meta.url);

export const read = (path) => readFile(new URL(path, root), 'utf8');
export const parseWorkflow = async (path) => JSON.parse(await read(path));
export const plain = (value) => JSON.parse(JSON.stringify(value));

export async function runSource(path, { input = [], refs = {}, code } = {}) {
  const js = code ?? await read(path);
  const inputItems = input.map((json) => ({ json }));
  const context = {
    $input: {
      first: () => inputItems[0] || { json: {} },
      all: () => inputItems,
    },
    $: (name) => {
      const value = refs[name];
      if (Array.isArray(value)) {
        const items = value.map((json) => ({ json }));
        return { first: () => items[0] || { json: {} }, all: () => items };
      }
      const item = { json: value || {} };
      return { first: () => item, all: () => [item] };
    },
  };
  const execute = runInNewContext(`(function($input, $) {\n${js}\n})`, context);
  return plain(execute(context.$input, context.$));
}
