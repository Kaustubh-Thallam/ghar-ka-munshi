import { forwardRef, type InputHTMLAttributes, type ReactNode } from "react";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, className = "", id, ...rest }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined);
    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-deep-brown-800">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {icon && (
            <span className="absolute left-3.5 text-deep-brown-500 pointer-events-none flex items-center">
              {icon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            className={`w-full h-12 rounded-xl border bg-cream-50 text-deep-brown-900 placeholder:text-deep-brown-400 transition-colors focus:border-saffron-500 focus:bg-white focus:ring-2 focus:ring-saffron-500/20 ${
              icon ? "pl-11 pr-4" : "px-4"
            } ${error ? "border-red-400" : "border-deep-brown-200"} ${className}`}
            {...rest}
          />
        </div>
        {error && <p className="text-xs text-red-600 font-medium">{error}</p>}
      </div>
    );
  },
);

Input.displayName = "Input";

