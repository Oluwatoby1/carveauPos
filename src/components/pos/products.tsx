"use client"
import * as React from "react"
import { PlusIcon, TagIcon, UploadIcon } from "lucide-react"
import { EmptyNote, FilterBar, PageHeader, Section, SimpleSelect, StockBadge, onEnter } from "@/components/shared/common"
import { openCategories, openImport, prodForm } from "@/components/pos/product-dialogs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { N, sum } from "@/lib/format"
import { can, catName, categories, products, stockState, useStore } from "@/lib/store"
import { productFilter } from "@/lib/ui-state"

export function Products() {
  useStore()
  const [f, setF] = productFilter.use()
  const [q, setQ] = React.useState(f.q)
  React.useEffect(() => {
    const t = setTimeout(() => setF((x) => ({ ...x, q })), 250)
    return () => clearTimeout(t)
  }, [q, setF])
  const all = products()
  let list = all
  const s = f.q.toLowerCase()
  if (s) list = list.filter((p) => p.name.toLowerCase().includes(s) || (p.barcode || "").includes(s))
  if (f.cat) list = list.filter((p) => p.categoryId === f.cat)
  if (f.state) list = list.filter((p) => stockState(p) === f.state)
  list = [...list].sort((a, b) => a.name.localeCompare(b.name))
  const ed = can("editProducts")
  const value = sum(all, (p) => Math.max(0, p.qty) * p.cost)

  return (
    <>
      <PageHeader
        title="Products"
        description={`${all.length} products · ${categories().length} categories${ed ? " · stock value at cost " + N(value) : ""}`}
        actions={
          ed && (
            <>
              <Button variant="outline" onClick={openCategories}>
                <TagIcon data-icon="inline-start" />
                Categories
              </Button>
              <Button variant="outline" onClick={openImport}>
                <UploadIcon data-icon="inline-start" />
                Upload CSV
              </Button>
              <Button onClick={() => prodForm(null)} data-act="newProd">
                <PlusIcon data-icon="inline-start" />
                Add product
              </Button>
            </>
          )
        }
      />
      <Section>
        <FilterBar>
          <Input id="pq" className="w-56" placeholder="Search name or barcode" aria-label="Search products" value={q} onChange={(e) => setQ(e.target.value)} />
          <SimpleSelect label="Category" value={f.cat} onChange={(cat) => setF({ ...f, cat })} options={[["", "All categories"], ...categories().map((c) => [c.id, c.name] as [string, string])]} />
          <SimpleSelect label="Stock status" value={f.state} onChange={(state) => setF({ ...f, state })} options={[["", "Any stock level"], ["ok", "In stock"], ["low", "Low stock"], ["out", "Out of stock"]]} />
        </FilterBar>
        {list.length ? (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Barcode</TableHead>
                {ed && <TableHead className="text-right">Cost</TableHead>}
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">In stock</TableHead>
                <TableHead className="text-right">Low at</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((p) => (
                <TableRow
                  key={p.id}
                  data-prod={p.id}
                  className={ed ? "cursor-pointer" : undefined}
                  tabIndex={ed ? 0 : undefined}
                  onClick={ed ? () => prodForm(p) : undefined}
                  onKeyDown={ed ? onEnter(() => prodForm(p)) : undefined}
                >
                  <TableCell className="font-medium">{p.name}</TableCell>
                  <TableCell>{catName(p.categoryId)}</TableCell>
                  <TableCell className="text-muted-foreground">{p.barcode || "—"}</TableCell>
                  {ed && <TableCell className="text-right tabular">{N(p.cost)}</TableCell>}
                  <TableCell className="text-right tabular">{N(p.price)}</TableCell>
                  <TableCell className="text-right tabular">
                    {p.qty} {p.unit}
                  </TableCell>
                  <TableCell className="text-right tabular">{p.low}</TableCell>
                  <TableCell>
                    <StockBadge p={p} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        ) : (
          <EmptyNote>{all.length ? "No products match." : "No products yet. Add them one by one or upload a CSV file."}</EmptyNote>
        )}
      </Section>
    </>
  )
}
