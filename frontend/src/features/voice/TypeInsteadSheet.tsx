import { useEffect, useState } from "react";
import { Send } from "lucide-react";
import { Sheet } from "@/components/ui/Sheet";
import { Button } from "@/components/ui/Button";
import { useT } from "@/lib/i18n";

interface TypeInsteadSheetProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (text: string) => void;
  initialText?: string;
}

export function TypeInsteadSheet({
  isOpen,
  onClose,
  onSubmit,
  initialText,
}: TypeInsteadSheetProps) {
  const { t } = useT();
  const [text, setText] = useState("");

  useEffect(() => {
    if (isOpen && initialText) {
      setText(initialText);
    }
  }, [isOpen, initialText]);

  const quickExamples = [t("exGas"), t("exLent"), t("exBill")];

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
      title={t("typeTitle")}
      subtitle={t("typeSubtitle")}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <label htmlFor="type-instead-note" className="sr-only">
          {t("typeTitle")}
        </label>
        <textarea
          id="type-instead-note"
          name="note"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t("typePlaceholder")}
          className="w-full rounded-2xl border border-deep-brown-200 bg-white p-3.5 text-deep-brown-900 placeholder:text-deep-brown-400 focus:border-saffron-500 focus:ring-2 focus:ring-saffron-500/20 resize-none"
        />

        <div className="flex flex-wrap gap-2">
          {quickExamples.map((ex) => (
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
          {t("extractToLedger")}
        </Button>
      </form>
    </Sheet>
  );
}

