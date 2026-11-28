'use client'

import React, {
    createContext,
    useContext,
    useRef,
    useState,
    forwardRef,
    useImperativeHandle,
} from 'react'
import classNames from 'classnames'
import styles from './style.module.scss'

interface InputOTPContextValue {
    value: string
    maxLength: number
    disabled: boolean
    isFocused: boolean
    focusedIndex: number
    focusInput: (index?: number) => void
    hasError?: boolean
}

const InputOTPContext = createContext<InputOTPContextValue | null>(null)

function useInputOTPContext() {
    const context = useContext(InputOTPContext)
    if (!context) {
        throw new Error('InputOTP subcomponents must be used within <InputOTP>')
    }
    return context
}

export interface InputOTPProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'onChange'> {
    value?: string
    onChange?: (value: string) => void
    /** Вызывается, когда введена последняя цифра кода */
    onComplete?: (value: string) => void
    /** Растянуть слоты на всю ширину контейнера */
    fullWidth?: boolean
    maxLength?: number
    disabled?: boolean
    autoFocus?: boolean
    hasError?: boolean
    id?: string
    children?: React.ReactNode
}

export interface InputOTPApi {
    focus: () => void
    blur: () => void
    clear: () => void
}

export const InputOTP = forwardRef<InputOTPApi, InputOTPProps>(function InputOTP(
    {
        value = '',
        onChange,
        onComplete,
        fullWidth = false,
        maxLength = 6,
        disabled = false,
        autoFocus = false,
        hasError = false,
        id,
        className,
        children,
        ...restProps
    },
    ref
) {
    const inputRef = useRef<HTMLInputElement>(null)
    const [isFocused, setIsFocused] = useState(false)
    const [selectionIndex, setSelectionIndex] = useState<number>(0)

    useImperativeHandle(ref, () => ({
        focus: () => inputRef.current?.focus(),
        blur: () => inputRef.current?.blur(),
        clear: () => onChange?.(''),
    }))

    const focusInput = (index?: number) => {
        if (disabled) return
        inputRef.current?.focus()
        if (typeof index === 'number') {
            const targetPos = Math.min(index, value.length)
            inputRef.current?.setSelectionRange(targetPos, targetPos)
            setSelectionIndex(targetPos)
        }
    }

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const cleaned = e.target.value.replace(/\D/g, '').slice(0, maxLength)
        onChange?.(cleaned)
        setSelectionIndex(cleaned.length)
        if (cleaned.length === maxLength && value.length < maxLength) {
            onComplete?.(cleaned)
        }
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'ArrowLeft') {
            setSelectionIndex((prev) => Math.max(0, prev - 1))
        } else if (e.key === 'ArrowRight') {
            setSelectionIndex((prev) => Math.min(value.length, prev + 1))
        }
    }

    const handleFocus = () => {
        setIsFocused(true)
        setSelectionIndex(Math.min(value.length, maxLength - 1))
    }

    const handleBlur = () => {
        setIsFocused(false)
    }

    const currentFocusedIndex = isFocused ? Math.min(value.length, maxLength - 1) : -1

    return (
        <InputOTPContext.Provider
            value={{
                value,
                maxLength,
                disabled,
                isFocused,
                focusedIndex: currentFocusedIndex,
                focusInput,
                hasError,
            }}
        >
            <div
                className={classNames(styles.otpContainer, { [styles.disabled]: disabled, [styles.fullWidth]: fullWidth }, className)}
                onClick={() => focusInput()}
                {...restProps}
            >
                <input
                    ref={inputRef}
                    id={id}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="one-time-code"
                    maxLength={maxLength}
                    value={value}
                    disabled={disabled}
                    autoFocus={autoFocus}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                    className={styles.hiddenInput}
                    aria-label="Код подтверждения"
                />
                {children}
            </div>
        </InputOTPContext.Provider>
    )
})

export interface InputOTPGroupProps extends React.HTMLAttributes<HTMLDivElement> {
    children?: React.ReactNode
}

export function InputOTPGroup({ className, children, ...props }: InputOTPGroupProps) {
    const { hasError } = useInputOTPContext()
    return (
        <div
            className={classNames(styles.otpGroup, { [styles.hasError]: hasError }, className)}
            {...props}
        >
            {children}
        </div>
    )
}

export interface InputOTPSeparatorProps extends React.HTMLAttributes<HTMLDivElement> {}

export function InputOTPSeparator({ className, children, ...props }: InputOTPSeparatorProps) {
    return (
        <div
            role="separator"
            aria-hidden="true"
            className={classNames(styles.otpSeparator, className)}
            {...props}
        >
            {children ?? '—'}
        </div>
    )
}

export interface InputOTPSlotProps extends React.HTMLAttributes<HTMLDivElement> {
    index: number
}

export function InputOTPSlot({ index, className, ...props }: InputOTPSlotProps) {
    const { value, isFocused, focusedIndex, disabled, focusInput } = useInputOTPContext()
    const char = value[index] ?? ''
    const isSlotFocused = isFocused && (focusedIndex === index || (focusedIndex === -1 && index === value.length))

    return (
        <div
            className={classNames(
                styles.otpSlot,
                {
                    [styles.isFocused]: isSlotFocused && !disabled,
                    [styles.isActive]: Boolean(char),
                },
                className
            )}
            onClick={(e) => {
                e.stopPropagation()
                focusInput(index)
            }}
            {...props}
        >
            {char}
            {isSlotFocused && !char && !disabled && (
                <span className={styles.fakeCaret} aria-hidden="true" />
            )}
        </div>
    )
}

export interface FieldProps extends React.HTMLAttributes<HTMLDivElement> {
    children?: React.ReactNode
}

export function Field({ className, children, ...props }: FieldProps) {
    return (
        <div className={classNames(styles.field, className)} {...props}>
            {children}
        </div>
    )
}

export interface FieldLabelProps extends React.LabelHTMLAttributes<HTMLLabelElement> {
    children?: React.ReactNode
}

export function FieldLabel({ className, children, ...props }: FieldLabelProps) {
    return (
        <label className={classNames(styles.fieldLabel, className)} {...props}>
            {children}
        </label>
    )
}
