import { Package, Pencil, X } from 'lucide-react';
import { Button } from '@frontend/components/ui';
import { groupItemsByProduct, type OrderLine } from '@frontend/lib/orders/order-draft';

interface Props {
  lines: OrderLine[];
  editingKey: string | null;
  maxItems: number;
  fields: Record<string, string>;
  onEdit: (line: OrderLine) => void;
  onRemove: (key: string) => void;
}

export function AddedOrderItems({ lines, editingKey, maxItems, fields, onEdit, onRemove }: Props) {
  const grouped = groupItemsByProduct(lines.map((line, index) => ({ ...line, index })));

  return (
    <section className="order-added-section" aria-labelledby="order-added-heading">
      <div className="order-added-heading">
        <h2 id="order-added-heading">Added items</h2>
        <span className="badge">{lines.length} / {maxItems}</span>
      </div>
      <div className="product-blocks">
        {Array.from(grouped).map(([name, group]) => (
          <section className="card" key={name} aria-label={`${name} added items`}>
            <div className="card-header"><Package size={20} /><h2>{name}</h2></div>
            <ul className="order-added-items">
              {group.map(line => {
                const itemErrors = [...new Set(Object.entries(fields)
                  .filter(([path]) => path.startsWith(`items.${line.index}.`))
                  .map(([, message]) => message))];

                return (
                  <li key={line.key} aria-label={`Item ${line.index + 1}`} className={editingKey === line.key ? 'order-added-item editing' : 'order-added-item'}>
                    <div className="order-added-item-heading">
                      <strong>Item {String(line.index + 1).padStart(2, '0')}</strong>
                      <div className="order-added-item-actions">
                        <Button variant="ghost" type="button" aria-label={`Edit item ${line.index + 1}`} disabled={editingKey === line.key} onClick={() => onEdit(line)}><Pencil size={16} />Edit</Button>
                        <Button variant="ghost" type="button" aria-label={`Remove item ${line.index + 1}`} onClick={() => onRemove(line.key)}><X size={17} />Remove</Button>
                      </div>
                    </div>
                    <dl className="order-added-item-options">
                      {line.quality && <div><dt>Quality</dt><dd>{line.quality}</dd></div>}
                      {line.shade && <div><dt>Shade</dt><dd>{line.shade}</dd></div>}
                      <div><dt>Pack size</dt><dd>{line.packSize}</dd></div>
                      <div><dt>Packs</dt><dd>{line.quantity.toLocaleString('en-IN')}</dd></div>
                    </dl>
                    {itemErrors.map(message => <p className="field-error" key={message}>{message}</p>)}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </section>
  );
}
