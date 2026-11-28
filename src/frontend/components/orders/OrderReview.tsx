import { Package } from 'lucide-react';
import { DELIVERY_LABEL } from '@shared/delivery-type';
import type { DeliveryType, OrderItem } from '@shared/types';
import { groupItemsByProduct } from '@frontend/lib/orders/order-draft';

interface Props {
  items: OrderItem[];
  delivery: DeliveryType | '';
  transportName?: string;
  remark: string;
}

export function OrderReview({ items, delivery, transportName, remark }: Props) {
  const grouped = groupItemsByProduct(items);

  return (
    <div className="review-content">
      <div className="banner banner-info">Orders cannot be edited after submission. Check each product, its options and quantities.</div>
      {Array.from(grouped).map(([product, lines]) => {
        const hasQuality = lines.some(line => line.quality);
        const hasShade = lines.some(line => line.shade);

        return (
          <section className="card" key={product}>
            <div className="card-header"><Package size={21} /><h2>{product}</h2></div>
            <div className="table-wrap">
              <table className="data-table order-items-table" role="table">
                <thead role="rowgroup">
                  <tr role="row">
                    {hasQuality && <th role="columnheader">Quality</th>}
                    {hasShade && <th role="columnheader">Shade</th>}
                    <th role="columnheader">Pack size</th>
                    <th role="columnheader">Packs</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {lines.map((line, index) => (
                    <tr key={index} role="row">
                      {hasQuality && <td role="cell" data-label="Quality">{line.quality || '—'}</td>}
                      {hasShade && <td role="cell" data-label="Shade">{line.shade || '—'}</td>}
                      <td role="cell" data-label="Pack size">{line.packSize}</td>
                      <td role="cell" data-label="Packs">{line.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      <div className="card card-body">
        <div className="info-block"><span className="info-label">Delivery</span><p>{delivery && DELIVERY_LABEL[delivery]}</p></div>
        {delivery === 'transport' && <div className="info-block"><span className="info-label">Transport company</span><p>{transportName || 'Selected transport (unavailable)'}</p></div>}
        {remark && <div className="info-block"><span className="info-label">Remark</span><p className="remark-text">{remark}</p></div>}
      </div>
    </div>
  );
}
