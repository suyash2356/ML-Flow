import type { ContentBlock } from '../../services/learning';

export function ContentBlockRenderer({ blocks }: { blocks: ContentBlock[] }) {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return <p style={{ color: '#7c879b', fontSize: '0.85rem' }}>No content blocks yet.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading':
            return (
              <h4 key={idx} style={{ margin: '0.25rem 0 0', color: '#ffffff', fontSize: '1rem' }}>
                {block.text}
              </h4>
            );
          case 'paragraph':
            return (
              <p key={idx} style={{ margin: 0, color: '#cbd5e1', fontSize: '0.88rem', lineHeight: 1.6 }}>
                {block.text}
              </p>
            );
          case 'list':
            return (
              <ul key={idx} style={{ margin: 0, paddingLeft: '1.25rem', color: '#cbd5e1', fontSize: '0.86rem', lineHeight: 1.6 }}>
                {(block.items ?? []).map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            );
          case 'code':
            return (
              <pre
                key={idx}
                style={{
                  margin: 0,
                  padding: '0.85rem',
                  background: '#0b1018',
                  border: '1px solid rgba(255,255,255,0.08)',
                  borderRadius: '8px',
                  color: '#e2e8f0',
                  fontSize: '0.8rem',
                  overflowX: 'auto',
                }}
              >
                <code>{block.text}</code>
              </pre>
            );
          case 'formula':
            return (
              <div
                key={idx}
                style={{
                  padding: '0.65rem 0.9rem',
                  background: 'rgba(232,168,92,0.08)',
                  border: '1px solid rgba(232,168,92,0.25)',
                  borderRadius: '8px',
                  color: '#f3c68f',
                  fontFamily: 'monospace',
                  fontSize: '0.85rem',
                }}
              >
                {block.text}
              </div>
            );
          case 'callout':
            return (
              <div
                key={idx}
                style={{
                  padding: '0.75rem 0.95rem',
                  borderRadius: '8px',
                  background:
                    block.variant === 'warning'
                      ? 'rgba(239,68,68,0.12)'
                      : block.variant === 'tip'
                        ? 'rgba(52,211,153,0.1)'
                        : 'rgba(96,165,250,0.1)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  color: '#e2e8f0',
                  fontSize: '0.84rem',
                }}
              >
                {block.text}
              </div>
            );
          case 'image':
            return block.url ? (
              <img
                key={idx}
                src={block.url}
                alt={block.alt || 'Concept illustration'}
                style={{ maxWidth: '100%', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.08)' }}
              />
            ) : null;
          case 'table':
            return (
              <div key={idx} style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  {block.headers && (
                    <thead>
                      <tr>
                        {block.headers.map((h, i) => (
                          <th
                            key={i}
                            style={{
                              padding: '0.45rem 0.65rem',
                              textAlign: 'left',
                              borderBottom: '1px solid rgba(255,255,255,0.1)',
                              color: '#e8a85c',
                            }}
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                  )}
                  <tbody>
                    {(block.rows ?? []).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            style={{
                              padding: '0.45rem 0.65rem',
                              borderBottom: '1px solid rgba(255,255,255,0.06)',
                              color: '#cbd5e1',
                            }}
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return null;
        }
      })}
    </div>
  );
}
