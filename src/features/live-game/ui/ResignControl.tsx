/** Resign, after "Resign this game?" (the UI kit's confirm dialog; "No" is the safe default). */
import { useState } from 'react';
import { AlertDialog, Button } from '../../../shared/ui/index.ts';

export function ResignControl({ onResign }: { onResign(): void }) {
  const [confirming, setConfirming] = useState(false);
  return (
    <>
      <Button size="sm" onClick={() => setConfirming(true)}>
        Resign
      </Button>
      <AlertDialog
        open={confirming}
        title="Resign this game?"
        description="Your opponent wins. This can't be undone."
        cancelLabel="No"
        confirmLabel="Yes, resign"
        onClose={() => setConfirming(false)}
        onConfirm={() => {
          onResign();
          setConfirming(false);
        }}
      />
    </>
  );
}
