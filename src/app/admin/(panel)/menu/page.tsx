import { db } from "@/lib/db";
import { centsToInput } from "@/lib/admin/form";
import { Flash } from "@/components/admin/flash";
import { ConfirmButton } from "@/components/admin/confirm-button";
import {
  deleteItemAction,
  saveCategoryAction,
  saveItemAction,
} from "./actions";
export const metadata = { title: "Menu" };
export default async function Menu({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const categories = await db.menuCategory.findMany({
    orderBy: { sortOrder: "asc" },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
  return (
    <>
      <header className="admin-header">
        <h1>Menu</h1>
        <p>Prices in USD. These are used for food delivery orders.</p>
      </header>
      <Flash params={await searchParams} />
      {categories.map((category) => (
        <section
          className="admin-card"
          key={category.id}
          id={`cat-${category.id}`}
        >
          <form
            action={saveCategoryAction}
            className="admin-form admin-inline-form"
          >
            <input type="hidden" name="id" value={category.id} />
            <label>
              Category
              <input
                name="name"
                required
                maxLength={60}
                defaultValue={category.name}
              />
            </label>
            <label>
              Order
              <input
                name="sortOrder"
                type="number"
                min={0}
                max={999}
                defaultValue={category.sortOrder}
              />
            </label>
            <label className="admin-check">
              <input
                type="checkbox"
                name="active"
                defaultChecked={category.active}
              />{" "}
              Shown
            </label>
            <button className="button button-small button-outline">
              Save category
            </button>
          </form>
          <div className="admin-table-wrap">
            <table className="admin-table admin-edit-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Description</th>
                  <th>Price (USD)</th>
                  <th>Order</th>
                  <th>Available</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {category.items.map((item) => {
                  const formId = `item-${item.id}`;
                  return (
                    <tr key={item.id}>
                      <td>
                        <input
                          form={formId}
                          name="name"
                          required
                          maxLength={80}
                          defaultValue={item.name}
                          aria-label="Item name"
                        />
                      </td>
                      <td>
                        <input
                          form={formId}
                          name="description"
                          maxLength={300}
                          defaultValue={item.description}
                          aria-label="Description"
                        />
                      </td>
                      <td>
                        <input
                          form={formId}
                          name="price"
                          required
                          inputMode="decimal"
                          defaultValue={centsToInput(item.price)}
                          aria-label="Price in USD"
                        />
                      </td>
                      <td>
                        <input
                          form={formId}
                          name="sortOrder"
                          type="number"
                          min={0}
                          max={999}
                          defaultValue={item.sortOrder}
                          aria-label="Sort order"
                        />
                      </td>
                      <td>
                        <input
                          form={formId}
                          type="checkbox"
                          name="available"
                          defaultChecked={item.available}
                          aria-label="Available"
                        />
                      </td>
                      <td className="admin-row-actions">
                        <form id={formId} action={saveItemAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <input
                            type="hidden"
                            name="categoryId"
                            value={category.id}
                          />
                          <button className="text-link">Save</button>
                        </form>
                        <form action={deleteItemAction}>
                          <input type="hidden" name="id" value={item.id} />
                          <ConfirmButton
                            message={`Delete ${item.name}?`}
                            className="text-link"
                          >
                            Delete
                          </ConfirmButton>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <form
            action={saveItemAction}
            className="admin-form admin-inline-form"
          >
            <input type="hidden" name="categoryId" value={category.id} />
            <label>
              New item
              <input name="name" required maxLength={80} />
            </label>
            <label>
              Description
              <input name="description" maxLength={300} />
            </label>
            <label>
              Price (USD)
              <input name="price" required inputMode="decimal" />
            </label>
            <button className="button button-small">Add item</button>
          </form>
        </section>
      ))}
      <section className="admin-card">
        <form
          action={saveCategoryAction}
          className="admin-form admin-inline-form"
        >
          <label>
            New category
            <input name="name" required maxLength={60} />
          </label>
          <label>
            Order
            <input
              name="sortOrder"
              type="number"
              min={0}
              max={999}
              defaultValue={categories.length}
            />
          </label>
          <button className="button button-small">Add category</button>
        </form>
      </section>
    </>
  );
}
