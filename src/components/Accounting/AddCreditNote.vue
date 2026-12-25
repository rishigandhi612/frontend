<template>
  <v-container fluid>
    <v-row justify="center">
      <v-col cols="12" lg="9">
        <v-card>
          <v-card-title class="primary white--text">
            <v-icon left color="white">mdi-file-document-edit-outline</v-icon>
            Register Credit Note
          </v-card-title>
          <v-card-text class="pt-5">
            <v-form ref="form" v-model="valid" @submit.prevent="submitCreditNote">
              <v-row>
                <v-col cols="12" md="6">
                  <v-autocomplete
                    v-model="form.customerId"
                    :items="customers"
                    :loading="customersLoading"
                    item-text="name"
                    item-value="_id"
                    label="Customer"
                    prepend-icon="mdi-account"
                    :rules="[requiredRule]"
                    outlined
                    clearable
                    @change="form.invoiceNumber = ''"
                  />
                </v-col>
                <v-col cols="12" md="6">
                  <v-text-field
                    v-model.trim="form.invoiceNumber"
                    label="Original Invoice Number"
                    placeholder="HT/336/2025-26"
                    prepend-icon="mdi-receipt-text"
                    :rules="[requiredRule]"
                    outlined
                  />
                </v-col>
                <v-col cols="12" md="6">
                  <v-select
                    v-model="form.reasonType"
                    :items="reasonTypes"
                    item-text="text"
                    item-value="value"
                    label="Credit Note Reason Type"
                    prepend-icon="mdi-format-list-bulleted"
                    :rules="[requiredRule]"
                    outlined
                  />
                </v-col>
                <v-col cols="12" md="6">
                  <v-text-field
                    v-model="form.noteDate"
                    label="Credit Note Date"
                    type="date"
                    prepend-icon="mdi-calendar"
                    :rules="[requiredRule]"
                    outlined
                  />
                </v-col>
                <v-col cols="12" v-if="requiresReason">
                  <v-textarea
                    v-model.trim="form.reason"
                    label="Reason"
                    hint="Required for price adjustments and other credit notes."
                    persistent-hint
                    :rules="requiresReason ? [requiredRule] : []"
                    rows="2"
                    outlined
                  />
                </v-col>
                <v-col cols="12">
                  <v-textarea
                    v-model.trim="form.narration"
                    label="Narration"
                    rows="2"
                    outlined
                  />
                </v-col>

                <template v-if="requiresRolls">
                  <v-col cols="12">
                    <v-text-field
                      v-model="rollIdsText"
                      label="Returned Roll IDs"
                      hint="Enter roll IDs separated by commas. The controller checks these against the invoice."
                      persistent-hint
                      :rules="[requiredRule]"
                      prepend-icon="mdi-package-variant"
                      outlined
                    />
                  </v-col>
                </template>

                <template v-if="requiresRateDetails">
                  <v-col cols="12" sm="4">
                    <v-text-field
                      v-model.number="form.netWeight"
                      label="Net Weight (Kg)"
                      type="number"
                      min="0.001"
                      step="0.001"
                      :rules="[positiveRule]"
                      outlined
                    />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-text-field
                      v-model.number="form.originalRate"
                      label="Original Rate (₹/Kg)"
                      type="number"
                      min="0.01"
                      step="0.01"
                      :rules="[positiveRule]"
                      outlined
                    />
                  </v-col>
                  <v-col cols="12" sm="4">
                    <v-text-field
                      v-model.number="form.revisedRate"
                      label="Revised Rate (₹/Kg)"
                      type="number"
                      min="0.01"
                      step="0.01"
                      :rules="[positiveRule]"
                      outlined
                    />
                  </v-col>
                </template>

                <v-col cols="12" md="4">
                  <v-text-field
                    v-model.number="form.taxableAmount"
                    label="Taxable Amount (₹)"
                    type="number"
                    min="0.01"
                    step="0.01"
                    :rules="[positiveRule]"
                    outlined
                  />
                </v-col>
                <v-col cols="12" sm="6" md="2">
                  <v-text-field
                    v-model.number="form.gstRate"
                    label="GST Rate (%)"
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    :rules="[gstRateRule]"
                    outlined
                  />
                </v-col>
                <v-col cols="12" sm="6" md="2">
                  <v-text-field
                    :value="formatCurrency(gstBreakdown.cgst)"
                    label="CGST"
                    readonly
                    outlined
                  />
                </v-col>
                <v-col cols="12" sm="6" md="2">
                  <v-text-field
                    :value="formatCurrency(gstBreakdown.sgst)"
                    label="SGST"
                    readonly
                    outlined
                  />
                </v-col>
                <v-col cols="12" sm="6" md="2">
                  <v-text-field
                    :value="formatCurrency(gstBreakdown.igst)"
                    label="IGST"
                    readonly
                    outlined
                  />
                </v-col>
                <v-col cols="12" sm="6" md="2">
                  <v-text-field v-model.number="form.otherCharges" label="Other Charges (₹)" type="number" min="0" step="0.01" :rules="[nonNegativeRule]" outlined />
                </v-col>
              </v-row>

              <v-alert type="info" text class="mt-2">
                <div v-if="customerState">
                  Customer state: <strong>{{ customerState }}</strong>.
                  {{ gstBreakdown.label }}
                </div>
                <div v-else class="mb-2">
                  Customer state is missing. Add the state to the customer record to calculate GST.
                </div>
                Total Credit Note Amount:
                <strong>{{ formatCurrency(totalAmount) }}</strong>
                <div class="caption mt-1">
                  Total is calculated from taxable amount, taxes, and other charges to match the controller validation.
                </div>
              </v-alert>

              <v-row justify="end" class="mt-3">
                <v-col cols="12" sm="auto">
                  <v-btn text @click="resetForm" :disabled="submitting">Clear</v-btn>
                  <v-btn color="primary" type="submit" :loading="submitting" :disabled="!valid || !form.customerId">
                    <v-icon left>mdi-content-save</v-icon>
                    Record Credit Note
                  </v-btn>
                </v-col>
              </v-row>
            </v-form>
          </v-card-text>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>

<script>
const createEmptyForm = () => {
  const now = new Date();
  const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return {
    customerId: null,
    invoiceNumber: "",
    reasonType: "PRICE_ADJUSTMENT",
    reason: "",
    narration: "",
    taxableAmount: null,
    gstRate: 18,
    otherCharges: 0,
    netWeight: null,
    originalRate: null,
    revisedRate: null,
    noteDate: localDate,
  };
};

export default {
  name: "AddCreditNote",
  data() {
    return {
      valid: false,
      submitting: false,
      customersLoading: false,
      rollIdsText: "",
      reasonTypes: [
        { text: "Goods Return", value: "GOODS_RETURN" },
        { text: "Damaged Goods", value: "DAMAGED_GOODS" },
        { text: "Rate Difference", value: "RATE_DIFFERENCE" },
        { text: "Price Adjustment", value: "PRICE_ADJUSTMENT" },
        { text: "Other", value: "OTHER" },
      ],
      form: createEmptyForm(),
    };
  },
  computed: {
    customers() {
      return this.$store.getters["customers/allCustomers"] || [];
    },
    selectedCustomer() {
      return this.customers.find(
        (customer) =>
          String(customer._id || customer.id) === String(this.form.customerId),
      );
    },
    customerState() {
      const customer = this.selectedCustomer;
      const gstin = String(customer?.gstin || customer?.gstNumber || "");
      return (
        customer?.address?.state ||
        customer?.state ||
        (gstin.startsWith("27")
          ? "Maharashtra"
          : /^\d{2}/.test(gstin)
            ? `GST state code ${gstin.slice(0, 2)}`
            : "")
      );
    },
    isMaharashtraCustomer() {
      const state = String(this.customerState || "")
        .trim()
        .toLowerCase();
      const gstin = String(
        this.selectedCustomer?.gstin || this.selectedCustomer?.gstNumber || "",
      );
      return state === "maharashtra" || state === "mh" || state === "27" || gstin.startsWith("27");
    },
    gstBreakdown() {
      const emptyBreakdown = { cgst: 0, sgst: 0, igst: 0, label: "" };
      if (!this.customerState || !this.toAmount(this.form.gstRate)) {
        return emptyBreakdown;
      }

      const taxableAmount = this.toAmount(this.form.taxableAmount);
      const gstRate = this.toAmount(this.form.gstRate);
      const taxAmount = this.toAmount((taxableAmount * gstRate) / 100);

      if (this.isMaharashtraCustomer) {
        const cgst = this.toAmount(taxAmount / 2);
        return {
          cgst,
          sgst: this.toAmount(taxAmount - cgst),
          igst: 0,
          label: "Intra-state GST is split between CGST and SGST.",
        };
      }

      return {
        cgst: 0,
        sgst: 0,
        igst: taxAmount,
        label: "Inter-state GST is applied as IGST.",
      };
    },
    requiresRolls() {
      return ["GOODS_RETURN", "DAMAGED_GOODS"].includes(this.form.reasonType);
    },
    requiresRateDetails() {
      return this.form.reasonType === "RATE_DIFFERENCE";
    },
    requiresReason() {
      return ["PRICE_ADJUSTMENT", "OTHER"].includes(this.form.reasonType);
    },
    totalAmount() {
      const total = [
        this.form.taxableAmount,
        this.gstBreakdown.cgst,
        this.gstBreakdown.sgst,
        this.gstBreakdown.igst,
        this.form.otherCharges,
      ].reduce((sum, value) => sum + this.toAmount(value), 0);
      return this.toAmount(total);
    },
  },
  methods: {
    emptyForm() {
      return createEmptyForm();
    },
    requiredRule(value) {
      return (value !== null && value !== undefined && String(value).trim() !== "") || "This field is required";
    },
    positiveRule(value) {
      return (Number.isFinite(Number(value)) && Number(value) > 0) || "Enter an amount greater than zero";
    },
    nonNegativeRule(value) {
      return (Number.isFinite(Number(value)) && Number(value) >= 0) || "Enter zero or a positive amount";
    },
    gstRateRule(value) {
      return (
        value !== null &&
        value !== "" &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0 &&
        Number(value) <= 100
      ) || "Enter a GST rate from 0 to 100%";
    },
    toAmount(value) {
      const amount = Number(value);
      return Number.isFinite(amount) ? Math.round((amount + Number.EPSILON) * 100) / 100 : 0;
    },
    formatCurrency(value) {
      return `₹${this.toAmount(value).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`;
    },
    resetForm() {
      this.form = this.emptyForm();
      this.rollIdsText = "";
      this.$refs.form?.resetValidation();
    },
    async submitCreditNote() {
      if (!this.$refs.form.validate()) return;
      if (this.totalAmount <= 0) return;
      if (this.toAmount(this.form.gstRate) > 0 && !this.customerState) {
        this.$store.commit("snackbar/SHOW_SNACKBAR", {
          message: "Customer state is required to calculate GST",
          color: "error",
        });
        return;
      }

      if (this.requiresRateDetails) {
        if (Number(this.form.revisedRate) >= Number(this.form.originalRate)) {
          this.$store.commit("snackbar/SHOW_SNACKBAR", {
            message: "Revised rate must be lower than the original rate for a credit note",
            color: "error",
          });
          return;
        }
        const rateDifference = this.toAmount(
          this.toAmount(this.form.originalRate) -
            this.toAmount(this.form.revisedRate),
        );
        const expectedTaxable = this.toAmount(
          Number(this.form.netWeight) * rateDifference,
        );
        if (expectedTaxable !== this.toAmount(this.form.taxableAmount)) {
          this.$store.commit("snackbar/SHOW_SNACKBAR", {
            message: `Taxable amount must equal net weight × rate difference (${this.formatCurrency(expectedTaxable)})`,
            color: "error",
          });
          return;
        }
      }

      const payload = {
        invoiceNumber: this.form.invoiceNumber.trim(),
        reasonType: this.form.reasonType,
        customerId: this.form.customerId,
        reason: this.form.reason.trim(),
        narration: this.form.narration.trim(),
        taxableAmount: this.toAmount(this.form.taxableAmount),
        cgst: this.gstBreakdown.cgst,
        sgst: this.gstBreakdown.sgst,
        igst: this.gstBreakdown.igst,
        otherCharges: this.toAmount(this.form.otherCharges),
        totalAmount: this.totalAmount,
        noteDate: this.form.noteDate,
        status: "POSTED",
      };

      if (this.requiresRolls) {
        payload.rollIds = this.rollIdsText
          .split(",")
          .map((rollId) => rollId.trim())
          .filter(Boolean);
      }
      if (this.requiresRateDetails) {
        payload.netWeight = Number(this.form.netWeight);
        payload.originalRate = this.toAmount(this.form.originalRate);
        payload.revisedRate = this.toAmount(this.form.revisedRate);
      }

      try {
        this.submitting = true;
        const result = await this.$store.dispatch("accounting/recordCreditNote", payload);
        this.$store.commit("snackbar/SHOW_SNACKBAR", {
          message: result?.noteNumber
            ? `Credit note ${result.noteNumber} recorded`
            : "Credit note recorded successfully",
          color: "success",
          timeout: 5000,
        });
        this.resetForm();
      } catch (error) {
        const message =
          error.response?.data?.message || error.message || "Failed to record credit note";
        this.$store.commit("snackbar/SHOW_SNACKBAR", {
          message,
          color: "error",
          timeout: 6000,
        });
      } finally {
        this.submitting = false;
      }
    },
  },
  async mounted() {
    if (!this.customers.length) {
      this.customersLoading = true;
      try {
        await this.$store.dispatch("customers/fetchCustomers");
      } catch (error) {
        this.$store.commit("snackbar/SHOW_SNACKBAR", {
          message: error.response?.data?.message || "Failed to load customers",
          color: "error",
        });
      } finally {
        this.customersLoading = false;
      }
    }
  },
};
</script>
