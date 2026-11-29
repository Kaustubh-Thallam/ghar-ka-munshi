import * as RadixSwitch from "@radix-ui/react-switch";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  id?: string;
  "aria-label"?: string;
}

export function Switch({ checked, onCheckedChange, id, "aria-label": ariaLabel }: SwitchProps) {
  return (
    <RadixSwitch.Root
      id={id}
      checked={checked}
      onCheckedChange={onCheckedChange}
      aria-label={ariaLabel}
      className={`w-12 h-7 rounded-full relative transition-colors duration-200 cursor-pointer border ${
        checked
          ? "bg-saffron-500 border-saffron-600"
          : "bg-deep-brown-200 border-deep-brown-300"
      }`}
    >
      <RadixSwitch.Thumb
        className={`block w-5 h-5 bg-white rounded-full shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </RadixSwitch.Root>
  );
}

