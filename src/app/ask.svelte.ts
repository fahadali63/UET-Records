/**
 * Asks before something that can't be undone. One dialog for the whole app (Confirm.svelte, mounted once in App).
 * Usage: if (await ask({ title, body, action: 'Remove', danger: true })) …
 */
export interface Question { title: string; body: string; action: string; danger?: boolean }
interface Open extends Question { answer: (yes: boolean) => void }

export const question = $state<{ open: Open | null }>({ open: null });

export function ask(q: Question): Promise<boolean> {
  return new Promise(answer => {
    question.open?.answer(false); // a newer question replaces an unanswered one
    question.open = { ...q, answer };
  });
}
