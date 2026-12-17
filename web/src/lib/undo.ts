// Undo for deletes: copy the parts of the store an action changes, run it, and offer Undo in the
// toast, which puts those parts back as they were.
import { useStore } from "../state/store";
import { toast } from "../components/ui/toast";

type State = ReturnType<typeof useStore.getState>;

export function withUndo(keys: (keyof State)[], action: () => void, message: string) {
	const before = Object.fromEntries(keys.map((k) => [k, useStore.getState()[k]])) as Partial<State>;
	action();
	toast(message, { ttl: 8000, action: { label: "Undo", run: () => useStore.setState(before) } });
}
