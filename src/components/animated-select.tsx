"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export interface AnimatedSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface AnimatedSelectProps {
  label: string;
  value: string;
  options: AnimatedSelectOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  labelClassName?: string;
  triggerClassName?: string;
}

interface MenuPosition {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
  side: "top" | "bottom";
}

export function AnimatedSelect({
  label,
  value,
  options,
  onChange,
  placeholder = "请选择",
  disabled = false,
  className = "",
  labelClassName = "",
  triggerClassName = "",
}: AnimatedSelectProps) {
  const triggerId = useId();
  const listId = useId();
  const labelId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const closeTimer = useRef<number | null>(null);
  const [mounted, setMounted] = useState(false);
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [position, setPosition] = useState<MenuPosition | null>(null);

  const selected = options.find((option) => option.value === value);
  const enabledIndexes = options.flatMap((option, index) => option.disabled ? [] : [index]);

  // Portal needs a browser document; render it only after hydration.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- portal mount guard
  useEffect(() => setMounted(true), []);

  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    const updatePosition = () => {
      const trigger = triggerRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width, 208), window.innerWidth - 16);
      const left = Math.min(Math.max(rect.left, 8), window.innerWidth - 8 - width);
      const spaceBelow = window.innerHeight - rect.bottom - 14;
      const spaceAbove = rect.top - 14;
      const side = spaceBelow < 240 && spaceAbove > spaceBelow ? "top" : "bottom";
      setPosition({
        left,
        width,
        side,
        maxHeight: Math.min(320, side === "bottom" ? spaceBelow : spaceAbove),
        ...(side === "bottom"
          ? { top: rect.bottom + 6 }
          : { bottom: window.innerHeight - rect.top + 6 }),
      });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeMenu(true);
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onEscape);
    };
    // closeMenu is stable for the lifetime of one open menu; dependencies are the open flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    optionRefs.current[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  function openMenu(preferLast = false) {
    if (disabled) return;
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled);
    setActiveIndex(
      selectedIndex >= 0
        ? selectedIndex
        : preferLast
          ? enabledIndexes.at(-1) ?? -1
          : enabledIndexes[0] ?? -1,
    );
    setClosing(false);
    setOpen(true);
  }

  function closeMenu(restoreFocus: boolean) {
    if (!open || closing) return;
    setClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      closeTimer.current = null;
      if (restoreFocus) triggerRef.current?.focus({ preventScroll: true });
    }, 120);
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    closeMenu(true);
  }

  function moveActive(direction: 1 | -1) {
    if (!enabledIndexes.length) return;
    const current = enabledIndexes.indexOf(activeIndex);
    const next = current < 0
      ? direction > 0 ? 0 : enabledIndexes.length - 1
      : (current + direction + enabledIndexes.length) % enabledIndexes.length;
    setActiveIndex(enabledIndexes[next]);
  }

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) openMenu(event.key === "ArrowUp");
      else moveActive(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (open && activeIndex >= 0) choose(activeIndex);
      else openMenu();
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(enabledIndexes[0] ?? -1);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(enabledIndexes.at(-1) ?? -1);
    }
  }

  function onListKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      choose(activeIndex);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(enabledIndexes[0] ?? -1);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(enabledIndexes.at(-1) ?? -1);
    } else if (event.key === "Tab") {
      closeMenu(false);
    }
  }

  return (
    <div className={`animated-select${open ? " is-open" : ""}${closing ? " is-closing" : ""} ${className}`.trim()}>
      <label className={`animated-select-label ${labelClassName}`.trim()} htmlFor={triggerId} id={labelId}>
        {label}
      </label>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listId}-option-${activeIndex}` : undefined}
        disabled={disabled}
        title={selected?.label ?? placeholder}
        className={`animated-select-trigger ${triggerClassName}`.trim()}
        onClick={() => open ? closeMenu(true) : openMenu()}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="animated-select-value">{selected?.label ?? placeholder}</span>
        <ChevronDown className="animated-select-chevron" size={14} aria-hidden="true" />
      </button>
      {mounted && open
        ? createPortal(
            <div
              ref={menuRef}
              className={`animated-select-menu${closing ? " is-closing" : ""}`}
              data-side={position?.side ?? "bottom"}
              style={{
                left: position?.left,
                width: position?.width,
                top: position?.top,
                bottom: position?.bottom,
                maxHeight: position?.maxHeight,
              }}
            >
              <div
                id={listId}
                role="listbox"
                aria-labelledby={labelId}
                className="animated-select-list"
                tabIndex={-1}
                onKeyDown={onListKeyDown}
              >
                {options.map((option, index) => {
                  const isSelected = option.value === value;
                  return (
                    <button
                      ref={(node) => { optionRefs.current[index] = node; }}
                      key={option.value}
                      id={`${listId}-option-${index}`}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={option.disabled || undefined}
                      disabled={option.disabled}
                      className={`animated-select-option${isSelected ? " is-selected" : ""}${activeIndex === index ? " is-active" : ""}`}
                      onPointerMove={() => { if (!option.disabled) setActiveIndex(index); }}
                      onClick={() => choose(index)}
                    >
                      <span className="animated-select-option-label">{option.label}</span>
                      {isSelected ? <Check className="animated-select-check" size={16} strokeWidth={2.25} aria-hidden="true" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
