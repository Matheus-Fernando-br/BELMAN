// Balão no estilo de conversa do WhatsApp (pré-visualização).
export function Bubble({ text, name, phone, error }: { text: string; name?: string; phone?: string; error?: string | null }) {
  return (
    <div className="st-wa-chat">
      {(name || phone) && (
        <div className="st-wa-chat-head">
          <span className="st-wa-avatar" aria-hidden="true">
            {(name || "?").trim().charAt(0).toUpperCase()}
          </span>
          <span>
            <strong>{name}</strong>
            {phone && <small>{phone}</small>}
          </span>
        </div>
      )}
      <div className="st-wa-chat-body">
        <div className="st-wa-bubble" data-error={error ? true : undefined}>
          <span style={{ whiteSpace: "pre-wrap" }}>{text || "Sua mensagem aparece aqui."}</span>
          <small>agora ✓✓</small>
        </div>
        {error && (
          <p className="st-wa-bubble-error" role="alert">
            Não será enviada: {error}
          </p>
        )}
      </div>
    </div>
  );
}
