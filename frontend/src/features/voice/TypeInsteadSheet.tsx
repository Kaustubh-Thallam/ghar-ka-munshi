import { useState } from "react";
import { Send } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";

interface TypeInsteadSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
}

const QUICK_EXAMPLES = [
  "Aaj gas book kiya",
  "Ravi ko 500 rupaye diye",
  "Electricity bill 1850 due on 15th",
];

export function TypeInsteadSheet({ isOpen, onClose, onSubmit }: TypeInsteadSheetProps) {
  const [text, setText] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSubmit(text.trim());
    setText("");
    onClose();
  };

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title="Type What Happened"
      subtitle="Write in English, Hinglish, Tanglish, or any Indian language"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label htmlFor="type-instead-note" className="sr-only">
          Household note
        </label>
        <textarea
          id="type-instead-note"
          name="note"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="e.g., Aaj gas book kiya, Ravi ko 500 rupaye diye, aur EB bill 15 tarikh ko hai..."
          className="w-full rounded-2xl border border-deep-brown-200 bg-white p-3.5 text-deep-brown-900 placeholder:text-deep-brown-400 focus:border-saffron-500 focus:ring-2 focus:ring-saffron-500/20 resize-none"
        />

        <div className="flex flex-wrap gap-2">
          {QUICK_EXAMPLES.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setText(ex)}
              className="text-xs px-3 py-1.5 rounded-full bg-cream-200 text-deep-brown-800 hover:bg-amber-100 border border-deep-brown-200/70 transition-colors"
            >
              {ex}
            </button>
          ))}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="w-full"
          disabled={!text.trim()}
          icon={<Send className="w-4 h-4" />}
        >
          Extract to Ledger
        </Button>
      </form>
    </Sheet>
  );
}

