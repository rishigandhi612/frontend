<template>
  <v-container fluid>
    <div class="d-flex align-center mb-4">
      <v-btn text to="/purchase-invoices"
        ><v-icon left>mdi-arrow-left</v-icon>Invoices</v-btn
      ><v-spacer />
      <h1>Purchase invoice</h1>
      <v-spacer /><v-btn
        color="error"
        outlined
        @click="removeInvoice"
        :loading="deleting"
        ><v-icon left>mdi-delete</v-icon>Delete</v-btn
      >
    </div>
    <v-progress-linear v-if="loading" indeterminate color="primary" />
    <v-alert v-if="error" type="error" dismissible
      >{{ error }}
      <ul v-if="validationErrors.length">
        <li v-for="(e, i) in validationErrors" :key="i">{{ e }}</li>
      </ul></v-alert
    >
    <template v-if="invoice">
      <v-card class="mb-4"
        ><v-card-title
          >{{ invoice.invoiceNumber }} <v-spacer /><v-chip
            :color="invoice.paymentStatus === 'PAID' ? 'success' : 'orange'"
            dark
            >{{ invoice.paymentStatus }}</v-chip
          ><v-chip class="ml-2" outlined>{{
            invoice.receiptStatus
          }}</v-chip></v-card-title
        ><v-card-text
          ><v-row
            ><v-col cols="6" md="3"
              ><div class="caption">Supplier</div>
              <strong>{{ invoice.supplier && invoice.supplier.name }}</strong>
              <div>{{ invoice.supplier && invoice.supplier.gstin }}</div></v-col
            ><v-col cols="6" md="2"
              ><div class="caption">Invoice date</div>
              <strong>{{ date(invoice.invoiceDate) }}</strong></v-col
            ><v-col cols="6" md="2"
              ><div class="caption">Financial year</div>
              <strong>{{ invoice.financialYear }}</strong></v-col
            ><v-col cols="6" md="2"
              ><div class="caption">Grand total</div>
              <strong>₹{{ money(invoice.grandTotal) }}</strong></v-col
            ><v-col cols="6" md="3"
              ><div class="caption">Paid / pending</div>
              <strong
                >₹{{ money(invoice.paidAmount) }} / ₹{{
                  money(invoice.pendingAmount)
                }}</strong
              ></v-col
            ></v-row
          ></v-card-text
        ></v-card
      >
      <v-card class="mb-4"
        ><v-card-title>Items and registered rolls</v-card-title
        ><v-data-table
          :headers="itemHeaders"
          :items="invoice.items || []"
          hide-default-footer
        >
          <template v-slot:[`item.totalPrice`]="{ item }"
            >₹{{ money(item.totalPrice) }}</template
          >
          <template v-slot:[`item.name`]="{ item }"
            ><div>{{ item.name }}</div>
            <div v-if="!item.productId" class="product-assign">
              <v-autocomplete
                v-model="item.pendingProductId"
                :items="products"
                item-text="name"
                item-value="id"
                label="Assign product"
                dense
                hide-details
              /><v-btn
                x-small
                color="primary"
                :disabled="!item.pendingProductId"
                :loading="assigningItemId === item.id"
                @click="assignProduct(item)"
                >Assign</v-btn
              >
            </div></template
          >
          <template v-slot:[`item.rolls`]="{ item }"
            ><span
              >{{ (item.inventory || []).length }} / {{ item.quantity }} kg
              registered</span
            ><v-btn
              v-if="item.productId"
              small
              text
              color="primary"
              @click="openRollDialog(item)"
              >Add rolls</v-btn
            ><span v-else class="caption grey--text"
              >Assign a product to receive stock</span
            >
            <div class="roll-list">
              <div
                v-for="roll in item.inventory || []"
                :key="roll.id || roll._id || roll.rollId"
              >
                <v-btn
                  text
                  x-small
                  color="primary"
                  :to="`/inventory/${roll.id || roll._id}`"
                  ><v-icon left x-small>mdi-open-in-new</v-icon
                  >{{ roll.rollId }}</v-btn
                ><span class="caption grey--text"
                  >{{ roll.netWeight }} kg ·
                  {{ roll.status || "available" }}</span
                >
              </div>
            </div></template
          > </v-data-table
        ><v-card-text class="text-right"
          >Subtotal ₹{{ money(invoice.subTotal) }} · Charges ₹{{
            money(invoice.otherCharges)
          }}
          · Discount ₹{{ money(invoice.discount) }} · Tax ₹{{
            money(
              Number(invoice.cgst) +
                Number(invoice.sgst) +
                Number(invoice.igst),
            )
          }}
          · <strong>Total ₹{{ money(invoice.grandTotal) }}</strong></v-card-text
        ></v-card
      >
      <v-card
        ><v-card-title>Update invoice details</v-card-title
        ><v-card-text
          ><v-row
            ><v-col cols="12" md="3"
              ><v-text-field
                v-model="edit.dueDate"
                label="Due date"
                type="date" /></v-col
            ><v-col cols="12" md="3"
              ><v-select
                v-model="edit.receiptStatus"
                :items="receiptStatuses"
                label="Receipt status" /></v-col
            ><v-col cols="12" md="3"
              ><v-text-field
                v-model="edit.ewbNo"
                label="E-way bill number" /></v-col
            ><v-col cols="12" md="3"
              ><v-text-field
                v-model="edit.vehicleNumber"
                label="Vehicle number" /></v-col
            ><v-col
              v-for="field in amountFields"
              :key="field.key"
              cols="6"
              md="2"
              ><v-text-field
                v-model="edit[field.key]"
                :label="field.label"
                type="number" /></v-col
            ><v-col cols="12" md="6"
              ><v-text-field
                v-model="edit.attachmentUrl"
                label="Attachment URL" /></v-col
            ><v-col cols="12"
              ><v-textarea
                v-model="edit.notes"
                label="Notes"
                rows="2" /></v-col></v-row></v-card-text
        ><v-card-actions
          ><v-spacer /><v-btn color="primary" @click="save" :loading="saving"
            >Save changes</v-btn
          ></v-card-actions
        ></v-card
      >
    </template>
    <v-dialog v-model="rollDialog" max-width="850"
      ><v-card
        ><v-card-title>Add received rolls</v-card-title
        ><v-card-text
          ><div v-for="(roll, i) in newRolls" :key="i">
            <v-row dense
              ><v-col cols="6" md="3"
                ><v-text-field v-model="roll.rollId" label="Roll ID *" /></v-col
              ><v-col cols="6" md="2"
                ><v-text-field
                  v-model="roll.netWeight"
                  label="Net weight kg *"
                  type="number" /></v-col
              ><v-col cols="6" md="2"
                ><v-text-field
                  v-model="roll.grossWeight"
                  label="Gross weight kg"
                  type="number" /></v-col
              ><v-col cols="6" md="2"
                ><v-text-field
                  v-model="roll.mtr"
                  label="Meters"
                  type="number" /></v-col
              ><v-col cols="6" md="2"
                ><v-text-field v-model="roll.type" label="Type" /></v-col
              ><v-col cols="1"
                ><v-btn icon @click="newRolls.splice(i, 1)"
                  ><v-icon>mdi-close</v-icon></v-btn
                ></v-col
              ></v-row
            >
          </div>
          <v-btn text color="primary" @click="blankRoll"
            >Add another roll</v-btn
          ></v-card-text
        ><v-card-actions
          ><v-spacer /><v-btn text @click="rollDialog = false">Cancel</v-btn
          ><v-btn color="primary" :loading="savingRolls" @click="saveRolls"
            >Register rolls</v-btn
          ></v-card-actions
        ></v-card
      ></v-dialog
    >
  </v-container>
</template>

<script>
import apiClient from "@/store/apiClient";
const roll = () => ({
  rollId: "",
  netWeight: "",
  grossWeight: "",
  mtr: "",
  type: "",
});
export default {
  name: "PurchaseInvoiceDetail",
  data: () => ({
    invoice: null,
    products: [],
    loading: false,
    saving: false,
    assigningItemId: null,
    deleting: false,
    savingRolls: false,
    error: "",
    validationErrors: [],
    rollDialog: false,
    selectedItem: null,
    newRolls: [roll()],
    receiptStatuses: ["PENDING", "IN_TRANSIT", "RECEIVED", "CANCELLED"],
    itemHeaders: [
      { text: "Product", value: "name" },
      { text: "HSN", value: "hsnCode" },
      { text: "Quantity kg", value: "quantity" },
      { text: "Rate", value: "unitPrice" },
      { text: "Amount", value: "totalPrice" },
      { text: "Roll registration", value: "rolls", sortable: false },
    ],
    amountFields: [
      { key: "otherCharges", label: "Other charges" },
      { key: "discount", label: "Discount" },
      { key: "cgst", label: "CGST" },
      { key: "sgst", label: "SGST" },
      { key: "igst", label: "IGST" },
      { key: "roundOff", label: "Round off" },
    ],
    edit: {},
  }),
  created() {
    this.load();
    this.loadProducts();
  },
  watch: {
    "$route.params.id"() {
      this.load();
    },
  },
  methods: {
    async loadProducts() {
      try {
        const r = await apiClient.get("/product");
        this.products = (r.data.data || []).map((p) => ({
          id: p.id || p._id,
          name: p.name,
          hsnCode: p.hsn_code || p.hsnCode,
        }));
      } catch (e) {
        /* Product assignment stays unavailable until products load. */
      }
    },
    async load() {
      this.loading = true;
      this.error = "";
      try {
        const r = await apiClient.get(
          `/purchase-invoices/${this.$route.params.id}`,
        );
        this.invoice = r.data.data;
        (this.invoice.items || []).forEach((item) =>
          this.$set(item, "pendingProductId", item.productId || ""),
        );
        this.edit = {
          dueDate: this.invoice.dueDate
            ? this.invoice.dueDate.slice(0, 10)
            : "",
          receiptStatus: this.invoice.receiptStatus,
          ewbNo: this.invoice.ewbNo || "",
          vehicleNumber: this.invoice.vehicleNumber || "",
          attachmentUrl: this.invoice.attachmentUrl || "",
          notes: this.invoice.notes || "",
          otherCharges: this.invoice.otherCharges,
          cgst: this.invoice.cgst,
          sgst: this.invoice.sgst,
          igst: this.invoice.igst,
          discount: this.invoice.discount,
          roundOff: this.invoice.roundOff,
        };
      } catch (e) {
        this.error =
          e.response?.data?.message || "Could not load purchase invoice.";
      } finally {
        this.loading = false;
      }
    },
    async save() {
      this.saving = true;
      this.error = "";
      try {
        await apiClient.patch(`/purchase-invoices/${this.invoice.id}`, {
          ...this.edit,
          dueDate: this.edit.dueDate || null,
        });
        await this.load();
      } catch (e) {
        this.error = e.response?.data?.message || "Could not update invoice.";
        this.validationErrors = e.response?.data?.errors || [];
      } finally {
        this.saving = false;
      }
    },
    async assignProduct(item) {
      const product = this.products.find((p) => p.id === item.pendingProductId);
      if (!product) return;
      this.assigningItemId = item.id;
      this.error = "";
      try {
        await apiClient.patch(
          `/purchase-invoices/${this.invoice.id}/items/${item.id}/product`,
          {
            productId: product.id,
            name: product.name,
            hsnCode: product.hsnCode,
          },
        );
        await this.load();
      } catch (e) {
        this.error = e.response?.data?.message || "Could not assign product.";
      } finally {
        this.assigningItemId = null;
      }
    },
    async removeInvoice() {
      if (
        !window.confirm(
          "Delete this purchase invoice? This is only allowed when it has no payments and its rolls remain available.",
        )
      )
        return;
      this.deleting = true;
      try {
        await apiClient.delete(`/purchase-invoices/${this.invoice.id}`);
        this.$router.replace("/purchase-invoices");
      } catch (e) {
        this.error = e.response?.data?.message || "Could not delete invoice.";
        this.validationErrors = e.response?.data?.errors || [];
      } finally {
        this.deleting = false;
      }
    },
    openRollDialog(item) {
      this.selectedItem = item;
      this.newRolls = [roll()];
      this.rollDialog = true;
    },
    blankRoll() {
      this.newRolls.push(roll());
    },
    async saveRolls() {
      this.savingRolls = true;
      this.error = "";
      try {
        const rolls = this.newRolls.map((r) => ({
          ...r,
          netWeight: Number(r.netWeight),
          grossWeight: r.grossWeight === "" ? undefined : Number(r.grossWeight),
          mtr: r.mtr === "" ? undefined : Number(r.mtr),
        }));
        await apiClient.post(
          `/purchase-invoices/${this.invoice.id}/items/${this.selectedItem.id}/rolls`,
          { rolls },
        );
        this.rollDialog = false;
        await this.load();
      } catch (e) {
        this.error = e.response?.data?.message || "Could not register rolls.";
        this.validationErrors = e.response?.data?.errors || [];
      } finally {
        this.savingRolls = false;
      }
    },
    date(v) {
      return v ? new Date(v).toLocaleDateString("en-IN") : "—";
    },
    money(v) {
      return Number(v || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    },
  },
};
</script>

<style scoped>
.roll-list {
  font-size: 12px;
  max-width: 430px;
  white-space: normal;
}
.roll-list > div {
  display: flex;
  align-items: center;
}
.product-assign {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 250px;
}
</style>
