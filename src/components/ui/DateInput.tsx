'use client';

import { useState, type InputHTMLAttributes } from 'react';

/**
 * HAMLET-styled native date control.
 * Supports controlled and uncontrolled use so desktop search and the mobile drawer
 * always reflect the same selected dates while preserving native date-picker behaviour.
 */
export function DateInput({
  placeholder = 'Add date',
  defaultValue,
  value,
  onChange,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [internalValue, setInternalValue] = useState(defaultValue ?? '');
  const currentValue = value !== undefined ? value : internalValue;
  return (
    <span className="hm-date-wrap" data-empty={currentValue ? 'false' : 'true'}>
      <input
        type="date"
        value={currentValue}
        onChange={event => {
          if (value === undefined) setInternalValue(event.target.value);
          onChange?.(event);
        }}
        {...rest}
      />
      <span className="hm-date-ph" aria-hidden="true">
        {placeholder}
      </span>
    </span>
  );
}
