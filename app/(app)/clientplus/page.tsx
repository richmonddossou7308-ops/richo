import { addProductAction, addProspectAction, createShopAction, moveOrder, moveProspect } from "@/lib/actions/app";
import { formatFcfa, subscriptionPrice } from "@/lib/clientplus/money";
import { listOrders, listProducts, listProspects, listShops, shopReport } from "@/lib/domain/data";
import { requireUser } from "@/lib/session";

export const dynamic = "force-dynamic";

const stages = ["nouveau", "qualifié", "commandé", "payé", "livré"];

export default async function ClientPlusPage() {
  const user = await requireUser();
  const shops = await listShops(user.id);
  const prices = subscriptionPrice();
  const blocks = await Promise.all(shops.map(async (shop) => ({
    shop,
    products: await listProducts(shop.id),
    prospects: await listProspects(shop.id),
    orders: await listOrders(shop.id),
    report: await shopReport(shop.id),
  })));
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-4 py-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">ClientPlus</h1>
        <p className="mt-2 text-muted">État bêta. Premier mois {formatFcfa(prices.beta)}, puis {formatFcfa(prices.monthly)} par mois. Aucun paiement n&apos;est encaissé : SASPay n&apos;est pas connecté.</p>
      </div>
      <form action={createShopAction} className="glass grid gap-2 rounded-[24px] p-4 sm:grid-cols-2">
        <input name="name" required placeholder="Nom de la boutique" className="h-11 rounded-2xl border border-black/10 px-3" />
        <input name="city" placeholder="Ville" className="h-11 rounded-2xl border border-black/10 px-3" />
        <input name="whatsapp" placeholder="WhatsApp" className="h-11 rounded-2xl border border-black/10 px-3" />
        <input name="hours" placeholder="Horaires" className="h-11 rounded-2xl border border-black/10 px-3" />
        <button className="btn-accent h-11 rounded-full px-4 text-sm sm:col-span-2" type="submit">Créer la boutique</button>
      </form>
      {blocks.map(({ shop, products, prospects, orders, report }) => (
        <section key={shop.id} className="space-y-4">
          <h2 className="text-2xl font-semibold">{shop.name}</h2>
          <p className="text-sm text-muted">{shop.city} · {shop.whatsapp} · {shop.hours}</p>
          <p className="text-sm">Prospects {report.prospects} · Commandes {report.orders} · Encaissé {formatFcfa(report.revenue)}</p>
          <form action={addProductAction} className="glass grid gap-2 rounded-[24px] p-4 sm:grid-cols-2">
            <input type="hidden" name="shopId" value={shop.id} />
            <input name="name" required placeholder="Produit" className="h-11 rounded-2xl border border-black/10 px-3" />
            <input name="price" required type="number" min={0} placeholder="Prix FCFA" className="h-11 rounded-2xl border border-black/10 px-3" />
            <input name="stock" type="number" min={0} placeholder="Stock" className="h-11 rounded-2xl border border-black/10 px-3" />
            <input name="description" placeholder="Description" className="h-11 rounded-2xl border border-black/10 px-3" />
            <button className="h-11 rounded-full border border-black/10 text-sm sm:col-span-2" type="submit">Ajouter le produit</button>
          </form>
          <ul className="space-y-2 text-sm">
            {products.map((product) => {
              const caption = `${product.name} — ${formatFcfa(Number(product.price_fcfa))} chez ${shop.name}${shop.city ? ` (${shop.city})` : ""}.${product.description ? ` ${product.description}` : ""} Commande sur WhatsApp, on te répond vite !`;
              const digits = (shop.whatsapp ?? "").replace(/\D/g, "");
              return (
                <li key={product.id} className="glass space-y-2 rounded-[18px] p-3">
                  <p>{product.name} — {formatFcfa(Number(product.price_fcfa))} — stock {product.stock}</p>
                  <p className="text-muted">Légende prête à publier : {caption}</p>
                  {digits ? (
                    <a className="btn-accent inline-flex h-10 items-center rounded-full px-4 text-sm" href={`https://wa.me/${digits}?text=${encodeURIComponent(`Bonjour ${shop.name}, je veux commander : ${product.name} (${formatFcfa(Number(product.price_fcfa))})`)}`} target="_blank" rel="noreferrer">
                      Commander sur WhatsApp
                    </a>
                  ) : <p className="text-muted">Ajoute le numéro WhatsApp de la boutique pour activer le lien de commande.</p>}
                </li>
              );
            })}
          </ul>
          <form action={addProspectAction} className="flex flex-wrap gap-2">
            <input type="hidden" name="shopId" value={shop.id} />
            <input name="name" required placeholder="Prospect" className="h-11 rounded-2xl border border-black/10 px-3" />
            <input name="phone" placeholder="Téléphone" className="h-11 rounded-2xl border border-black/10 px-3" />
            <button className="h-11 rounded-full border border-black/10 px-4 text-sm" type="submit">Ajouter</button>
          </form>
          <ul className="space-y-2">
            {prospects.map((prospect) => (
              <li key={prospect.id} className="flex flex-wrap items-center gap-2 text-sm">
                <span>{prospect.name} · {prospect.stage}</span>
                <form action={moveProspect} className="flex gap-2">
                  <input type="hidden" name="shopId" value={shop.id} />
                  <input type="hidden" name="id" value={prospect.id} />
                  <select name="stage" defaultValue={prospect.stage} className="rounded-full border border-black/10 px-2">
                    {stages.map((stage) => <option key={stage}>{stage}</option>)}
                  </select>
                  <button className="text-sm" type="submit">Mettre à jour</button>
                </form>
              </li>
            ))}
          </ul>
          <ul className="space-y-2 text-sm">
            {orders.map((order) => (
              <li key={order.id} className="glass rounded-[18px] p-3">
                <p>{formatFcfa(Number(order.total_fcfa))} — {order.status}</p>
                <p className="text-muted">{order.detail}</p>
                <form action={moveOrder} className="mt-2 flex gap-2">
                  <input type="hidden" name="shopId" value={shop.id} />
                  <input type="hidden" name="id" value={order.id} />
                  <select name="status" defaultValue={order.status} className="rounded-full border border-black/10 px-2">
                    {["commandé", "payé", "livré"].map((status) => <option key={status}>{status}</option>)}
                  </select>
                  <button type="submit">Statut</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
