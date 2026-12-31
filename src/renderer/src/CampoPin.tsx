type Props = { etiqueta: string; valor: string; onCambio: (pin: string) => void; autoFocus?: boolean; nota?: string };

export function CampoPin({ etiqueta, valor, onCambio, autoFocus, nota }: Props) {
  return (
    <label>
      {etiqueta}
      <input
        className="pin"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        value={valor}
        onChange={(e) => onCambio(e.target.value.replace(/\D/g, ''))}
        autoFocus={autoFocus}
      />
      {nota && <small>{nota}</small>}
    </label>
  );
}
