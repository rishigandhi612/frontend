<template>
  <v-container class="voucher pa-0 pa-sm-4">
    <div class="sheet">
      <header class="bar">
        <v-btn icon dark aria-label="Back" @click="goBack"
          ><v-icon>mdi-arrow-left</v-icon></v-btn
        >
        <h1>Payment voucher</h1>
        <input
          v-model="form.voucherDate"
          type="date"
          class="date"
          aria-label="Payment date"
        />
      </header>

      <v-form
        ref="form"
        @submit.prevent="save"
        @keydown.native.enter.capture="nextField"
      >
        <section>
          <div class="seg" role="radiogroup" aria-label="Payment type">
            <label
              v-for="k in kinds"
              :key="k.value"
              :class="{ on: kind === k.value }"
            >
              <input
                v-model="kind"
                type="radio"
                :value="k.value"
                @change="resetParty"
              />{{ k.text }}
            </label>
          </div>

          <v-autocomplete
            v-if="kind === 'supplier'"
            key="supplier"
            v-model="form.supplierId"
            :items="suppliers"
            item-text="name"
            item-value="id"
            label="Supplier"
            outlined
            dense
            clearable
            autofocus
            @change="loadBills"
          />
          <v-autocomplete
            v-else
            key="customer"
            v-model="form.customerId"
            :items="customers"
            item-text="name"
            item-value="_id"
            label="Customer"
            outlined
            dense
            clearable
            autofocus
          />

          <v-text-field
            v-model.number="form.totalAmount"
            class="amount"
            label="Amount"
            prefix="₹"
            type="number"
            inputmode="decimal"
            min="0.01"
            step="0.01"
            outlined
            persistent-hint
            :hint="amountInWords"
          />
        </section>

        <section>
          <div class="seg" role="radiogroup" aria-label="Payment method">
            <label
              v-for="m in methods"
              :key="m.value"
              :class="{ on: form.paymentMethod === m.value }"
            >
              <input
                v-model="form.paymentMethod"
                type="radio"
                :value="m.value"
                @change="resetPaymentFields"
              />{{ m.text }}
            </label>
          </div>

          <div class="grid">
            <v-autocomplete
              v-if="form.paymentMethod !== 'CASH'"
              v-model="form.bankId"
              :items="banks"
              item-text="name"
              item-value="_id"
              label="Pay from bank"
              outlined
              dense
              clearable
            />
            <v-text-field
              v-model="form.utrNumber"
              :label="kind === 'customer' ? 'UTR / reference' : 'UTR number'"
              outlined
              dense
            />
            <template
              v-if="kind === 'supplier' && form.paymentMethod === 'CHEQUE'"
            >
              <v-text-field
                v-model="form.chequeNumber"
                label="Cheque number"
                inputmode="numeric"
                outlined
                dense
              />
              <v-text-field
                v-model="form.chequeDate"
                label="Cheque date"
                type="date"
                outlined
                dense
              />
            </template>
            <v-text-field
              v-if="kind === 'supplier' && form.paymentMethod === 'UPI'"
              v-model="form.upiRef"
              label="UPI reference"
              outlined
              dense
            />
          </div>
        </section>

        <section v-if="kind === 'supplier' && form.supplierId">
          <div class="head">
            <h2>Unpaid bills</h2>
            <v-btn
              v-if="bills.length && form.totalAmount > 0"
              small
              text
              color="#14555f"
              @click="autoAllocate"
            >
              Fill oldest first
            </v-btn>
          </div>
          <v-progress-linear
            v-if="loadingBills"
            indeterminate
            color="#14555f"
          />
          <p v-else-if="!bills.length" class="muted">
            No unpaid bills. This payment will be recorded as an advance.
          </p>
          <div
            v-for="bill in bills"
            v-else
            :key="bill.id"
            class="bill"
            :class="{ on: bill.selected }"
          >
            <label>
              <input
                v-model="bill.selected"
                type="checkbox"
                @change="toggleBill(bill)"
              />
              <span>
                <strong>{{
                  bill.invoiceNumber || bill.billNumber || "—"
                }}</strong>
                <small>{{ displayDate(bill.invoiceDate) }}</small>
              </span>
              <span class="num"
                >₹{{ money(bill.pendingAmount) }}<small>pending</small></span
              >
            </label>
            <input
              v-if="bill.selected"
              v-model.number="bill.payNow"
              class="pay"
              type="number"
              inputmode="decimal"
              min="0"
              step="0.01"
              :aria-label="
                'Amount to pay for bill ' +
                (bill.invoiceNumber || bill.billNumber || '')
              "
            />
          </div>
        </section>

        <section>
          <v-textarea
            v-model="form.narration"
            label="Narration"
            rows="2"
            auto-grow
            outlined
            dense
            hide-details
          />
        </section>

        <footer>
          <v-alert
            v-if="error"
            type="error"
            dense
            text
            class="mb-2"
            role="alert"
            >{{ error }}</v-alert
          >
          <div v-if="kind === 'supplier' && allocated" class="totals">
            <span
              >Against bills <b>₹{{ money(allocated) }}</b></span
            >
            <span v-if="over" class="bad"
              >Over by <b>₹{{ money(over) }}</b></span
            >
            <span v-else
              >Advance <b>₹{{ money(unallocated) }}</b></span
            >
            <a v-if="!form.totalAmount" href="#" @click.prevent="useAllocated"
              >Use as amount</a
            >
          </div>
          <v-btn
            ref="saveBtn"
            type="submit"
            color="#14555f"
            dark
            large
            block
            :loading="saving"
            :disabled="saving"
          >
            Save payment<span v-if="form.totalAmount > 0"
              >&nbsp;of ₹{{ money(form.totalAmount) }}</span
            >
          </v-btn>
          <div class="keys d-none d-md-block">
            <kbd>Enter</kbd> next field <kbd>Ctrl</kbd>+<kbd>Enter</kbd> save
            <kbd>Esc</kbd> back
          </div>
        </footer>
      </v-form>
    </div>
  </v-container>
</template>

<script>
import apiClient from "@/store/apiClient";
import { mapGetters, mapActions } from "vuex";

const today = () => {
  const d = new Date();
  return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function words(n) {
  for (const [size, name] of [
    [1e7, "Crore"],
    [1e5, "Lakh"],
    [1e3, "Thousand"],
    [100, "Hundred"],
  ]) {
    if (n >= size)
      return `${words(Math.floor(n / size))} ${name} ${words(n % size)}`.trim();
  }
  return n < 20
    ? ONES[n]
    : `${TENS[Math.floor(n / 10)]} ${ONES[n % 10]}`.trim();
}

export default {
  data: () => ({
    kind: "supplier",
    kinds: [
      { text: "Pay a supplier", value: "supplier" },
      { text: "Refund a customer", value: "customer" },
    ],
    methods: [
      { text: "NEFT / RTGS", value: "NEFT_RTGS" },
      { text: "UPI", value: "UPI" },
      { text: "Cheque", value: "CHEQUE" },
      { text: "Cash", value: "CASH" },
    ],
    bills: [],
    loadingBills: false,
    saving: false,
    error: "",
    form: {
      supplierId: "",
      customerId: "",
      totalAmount: null,
      paymentMethod: "NEFT_RTGS",
      bankId: "",
      voucherDate: today(),
      utrNumber: "",
      chequeNumber: "",
      chequeDate: "",
      upiRef: "",
      narration: "",
    },
  }),
  computed: {
    ...mapGetters("suppliers", { suppliers: "allSuppliers" }),
    ...mapGetters("customers", { customers: "allCustomers" }),
    ...mapGetters("banks", { banks: "allBanks" }),
    allocated() {
      return (
        this.bills.reduce(
          (s, b) => s + (b.selected ? this.cents(b.payNow) : 0),
          0,
        ) / 100
      );
    },
    unallocated() {
      return (
        Math.max(
          0,
          this.cents(this.form.totalAmount) - this.cents(this.allocated),
        ) / 100
      );
    },
    over() {
      if (!this.form.totalAmount) return 0;
      return (
        Math.max(
          0,
          this.cents(this.allocated) - this.cents(this.form.totalAmount),
        ) / 100
      );
    },
    amountInWords() {
      const c = this.cents(this.form.totalAmount);
      if (c <= 0) return "";
      const rupees = Math.floor(c / 100);
      const paise = c % 100;
      const parts = [];
      if (rupees) parts.push(`${words(rupees)} Rupees`);
      if (paise) parts.push(`${words(paise)} Paise`);
      return `${parts.join(" and ")} only`;
    },
  },
  methods: {
    ...mapActions("suppliers", ["fetchSuppliers"]),
    ...mapActions("customers", ["fetchCustomers"]),
    ...mapActions("banks", ["fetchBanks"]),
    cents(v) {
      return Math.round(Number(v || 0) * 100);
    },
    money(v) {
      return Number(v || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    },
    displayDate(v) {
      return v ? new Date(v).toLocaleDateString("en-IN") : "—";
    },
    menuOpen() {
      return !!document.querySelector(".menuable__content__active");
    },
    nextField(e) {
      const el = e.target;
      // Leave Enter alone for open lists, buttons, new lines and Ctrl+Enter.
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey ||
        this.menuOpen() ||
        el.tagName !== "INPUT"
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      const fields = [
        ...this.$refs.form.$el.querySelectorAll(
          "input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([disabled]), textarea",
        ),
      ];
      const next = fields[fields.indexOf(el) + 1];
      (next || this.$refs.saveBtn.$el).focus();
    },
    onKey(e) {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && (key === "enter" || key === "s")) {
        e.preventDefault();
        this.save();
      } else if (key === "escape" && !this.menuOpen()) {
        this.goBack();
      }
    },
    goBack() {
      const f = this.form;
      const dirty =
        f.totalAmount || f.supplierId || f.customerId || f.narration;
      if (!dirty || window.confirm("Leave without saving this payment?"))
        this.$router.back();
    },
    resetParty() {
      this.form.supplierId = "";
      this.form.customerId = "";
      this.bills = [];
      this.error = "";
    },
    resetPaymentFields() {
      Object.assign(this.form, {
        bankId: "",
        chequeNumber: "",
        chequeDate: "",
        upiRef: "",
      });
    },
    toggleBill(bill) {
      if (!bill.selected) return (bill.payNow = 0);
      let fill = this.cents(bill.pendingAmount);
      if (this.form.totalAmount > 0) {
        const others = this.cents(this.allocated) - this.cents(bill.payNow);
        fill = Math.max(
          0,
          Math.min(fill, this.cents(this.form.totalAmount) - others),
        );
      }
      bill.payNow = fill / 100;
    },
    autoAllocate() {
      let left = this.cents(this.form.totalAmount);
      [...this.bills]
        .sort((a, b) => new Date(a.invoiceDate) - new Date(b.invoiceDate))
        .forEach((b) => {
          const pay = Math.max(0, Math.min(left, this.cents(b.pendingAmount)));
          b.selected = pay > 0;
          b.payNow = pay / 100;
          left -= pay;
        });
    },
    useAllocated() {
      this.form.totalAmount = this.allocated;
    },
    async loadBills() {
      this.bills = [];
      this.error = "";
      const supplierId = this.form.supplierId;
      if (!supplierId) return;
      this.loadingBills = true;
      try {
        const r = await apiClient.get(
          `/purchase-invoices?supplierId=${supplierId}&status=unpaid`,
        );
        if (supplierId !== this.form.supplierId) return; // a newer choice won
        this.bills = (r.data.data || []).map((b) => ({
          ...b,
          id: b.id || b._id,
          selected: false,
          payNow: 0,
        }));
      } catch (e) {
        if (supplierId === this.form.supplierId)
          this.error =
            e.response?.data?.message || "Could not load unpaid bills.";
      } finally {
        if (supplierId === this.form.supplierId || !this.form.supplierId)
          this.loadingBills = false;
      }
    },
    async save() {
      if (this.saving) return;
      this.error = "";
      const amount = this.cents(this.form.totalAmount);
      const isSupplier = this.kind === "supplier";
      if (!(isSupplier ? this.form.supplierId : this.form.customerId))
        return (this.error = `Select a ${this.kind} first.`);
      if (amount <= 0)
        return (this.error = "Enter a payment amount greater than zero.");
      if (this.form.paymentMethod !== "CASH" && !this.form.bankId)
        return (this.error = "Select a bank for this payment method.");
      const rows = this.bills.filter((b) => b.selected);
      if (rows.some((b) => this.cents(b.payNow) <= 0))
        return (this.error =
          "Enter an amount for each ticked bill, or untick it.");
      if (rows.some((b) => this.cents(b.payNow) > this.cents(b.pendingAmount)))
        return (this.error = "A bill payment exceeds its pending amount.");
      if (rows.reduce((s, b) => s + this.cents(b.payNow), 0) > amount)
        return (this.error = "Bill allocations exceed the payment amount.");

      const f = this.form;
      const payload = {
        voucherType: "PAYMENT",
        totalAmount: amount / 100,
        paymentMethod: f.paymentMethod,
        bankId: f.paymentMethod === "CASH" ? undefined : f.bankId,
        ...(isSupplier
          ? {
              supplierId: f.supplierId,
              voucherDate: f.voucherDate,
              utrNumber: f.utrNumber,
              narration: f.narration,
              chequeNumber: f.chequeNumber,
              chequeDate: f.chequeDate,
              upiRef: f.upiRef,
              allocations: rows.map((b) => ({
                purchaseInvoiceId: b.id,
                amount: this.cents(b.payNow) / 100,
              })),
            }
          : {
              customerId: f.customerId,
              transactionDate: f.voucherDate,
              reference: f.utrNumber,
              remarks: f.narration,
            }),
      };
      this.saving = true;
      try {
        const r = await apiClient.post("/transaction", payload);
        if (!r.data.success)
          throw new Error(r.data.message || "Payment could not be saved.");
        this.$store
          .dispatch("snackbar/showSnackbar", {
            message: "Payment saved.",
            color: "success",
          })
          .catch(() => {});
        this.$router.push("/transaction");
      } catch (e) {
        this.error =
          e.response?.data?.message ||
          e.message ||
          "Payment could not be saved.";
      } finally {
        this.saving = false;
      }
    },
  },
  mounted() {
    window.addEventListener("keydown", this.onKey, true);
  },
  beforeDestroy() {
    window.removeEventListener("keydown", this.onKey, true);
  },
  async created() {
    try {
      await Promise.all([
        this.fetchSuppliers(),
        this.fetchCustomers(),
        this.fetchBanks(),
      ]);
    } catch (_) {
      this.error =
        "Some payment options could not be loaded. Please refresh and try again.";
    }
  },
};
</script>

<style scoped>
.voucher {
  max-width: 720px;
}
.sheet {
  background: #fff;
  color: #17272b;
  border: 1px solid #cfdcda;
}
.bar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #14555f;
  color: #fff;
}
h1 {
  flex: 1;
  font-size: 1.05rem;
  font-weight: 600;
}
h2 {
  font-size: 0.95rem;
}
.date {
  color: #fff;
  color-scheme: dark;
  font-size: 16px;
}
section {
  padding: 16px 16px 4px;
  border-bottom: 1px solid #e1eae8;
}
.seg {
  display: flex;
  margin-bottom: 16px;
  border: 1px solid #14555f;
  border-radius: 4px;
  overflow: hidden;
}
.seg label {
  position: relative;
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 4px;
  text-align: center;
  font-size: 0.875rem;
  cursor: pointer;
}
.seg label + label {
  border-left: 1px solid #14555f;
}
.seg .on {
  background: #14555f;
  color: #fff;
}
.seg input {
  position: absolute;
  opacity: 0;
}
.seg label:focus-within {
  box-shadow: inset 0 0 0 3px #f2b705;
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  column-gap: 12px;
}
.amount ::v-deep input {
  font-size: 1.6rem;
  font-weight: 700;
  max-height: none;
  text-align: right;
}
.voucher ::v-deep .v-input--is-focused .v-input__slot {
  background: #fff5c4 !important;
}
.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.muted {
  color: #55696d;
  margin: 8px 0 12px;
}
.bill {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-top: 1px solid #e1eae8;
}
.bill.on {
  background: #eef6f4;
}
.bill label {
  flex: 1 1 280px;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 44px;
  cursor: pointer;
}
.bill label input {
  width: 20px;
  height: 20px;
  accent-color: #14555f;
}
.bill label span {
  flex: 1;
}
.bill small {
  display: block;
  color: #55696d;
}
.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.pay {
  flex: 1 0 130px;
  max-width: 100%;
  height: 44px;
  padding: 0 10px;
  font-size: 16px;
  text-align: right;
  color: #17272b;
  background: #fff;
  border: 1px solid #9bb3b0;
  border-radius: 4px;
}
.pay:focus {
  background: #fff5c4;
  outline: 2px solid #14555f;
}
footer {
  position: sticky;
  bottom: 0;
  z-index: 2;
  background: #fff;
  border-top: 2px solid #14555f;
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom, 0px));
}
.totals {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 0.875rem;
}
.bad {
  color: #b3261e;
}
.keys {
  margin-top: 8px;
  text-align: center;
  font-size: 0.75rem;
  color: #55696d;
}
</style>
