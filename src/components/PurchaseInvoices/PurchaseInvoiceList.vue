<template>
  <v-container fluid>
    <v-row align="center" class="mb-4">
      <v-col
        ><h1>Purchase invoices</h1>
        <div class="grey--text">
          Track supplier bills and received stock
        </div></v-col
      >
      <v-col cols="auto"
        ><v-btn
          outlined
          color="primary"
          class="mr-2"
          to="/purchase-invoices/import"
          ><v-icon left>mdi-file-excel</v-icon>Bulk import Excel</v-btn
        ><v-btn color="primary" to="/purchase-invoices/new"
          ><v-icon left>mdi-plus</v-icon>Register invoice</v-btn
        ></v-col
      >
    </v-row>
    <v-card>
      <v-card-title>
        <v-text-field
          v-model="search"
          label="Search invoice number"
          prepend-inner-icon="mdi-magnify"
          clearable
          hide-details
          class="mr-4"
          style="max-width: 300px"
          @keyup.enter="load"
        />
        <v-select
          v-model="filters.paymentStatus"
          :items="paymentStatuses"
          label="Payment status"
          clearable
          hide-details
          style="max-width: 190px"
          @change="load"
        />
        <v-spacer /><v-btn icon @click="load"
          ><v-icon>mdi-refresh</v-icon></v-btn
        >
      </v-card-title>
      <v-alert v-if="error" type="error" dense class="mx-4">{{
        error
      }}</v-alert>
      <v-data-table
        :headers="headers"
        :items="invoices"
        :loading="loading"
        :options.sync="options"
        :server-items-length="pagination.total"
        :footer-props="{ 'items-per-page-options': [10, 20, 50] }"
      >
        <template v-slot:[`item.invoiceDate`]="{ item }">{{
          date(item.invoiceDate)
        }}</template>
        <template v-slot:[`item.supplier`]="{ item }">{{
          (item.supplier && item.supplier.name) || "—"
        }}</template>
        <template v-slot:[`item.grandTotal`]="{ item }"
          >₹{{ money(item.grandTotal) }}</template
        >
        <template v-slot:[`item.pendingAmount`]="{ item }"
          >₹{{ money(item.pendingAmount) }}</template
        >
        <template v-slot:[`item.paymentStatus`]="{ item }"
          ><v-chip small :color="statusColor(item.paymentStatus)" dark>{{
            item.paymentStatus
          }}</v-chip></template
        >
        <template v-slot:[`item.receiptStatus`]="{ item }"
          ><v-chip small outlined>{{ item.receiptStatus }}</v-chip></template
        >
        <template v-slot:[`item.actions`]="{ item }"
          ><v-btn icon :to="`/purchase-invoices/${item.id}`"
            ><v-icon>mdi-open-in-new</v-icon></v-btn
          ></template
        >
        <template v-slot:no-data
          ><div class="pa-6 grey--text">
            No purchase invoices found.
          </div></template
        >
      </v-data-table>
    </v-card>
  </v-container>
</template>

<script>
import apiClient from "@/store/apiClient";
export default {
  name: "PurchaseInvoiceList",
  data: () => ({
    invoices: [],
    loading: false,
    error: "",
    search: "",
    filters: { paymentStatus: null },
    options: { page: 1, itemsPerPage: 20 },
    pagination: { total: 0 },
    paymentStatuses: ["UNPAID", "PARTIAL", "PAID", "OVERPAID"],
    headers: [
      { text: "Invoice #", value: "invoiceNumber" },
      { text: "Supplier", value: "supplier" },
      { text: "Date", value: "invoiceDate" },
      { text: "Total", value: "grandTotal" },
      { text: "Pending", value: "pendingAmount" },
      { text: "Payment", value: "paymentStatus" },
      { text: "Receipt", value: "receiptStatus" },
      { text: "", value: "actions", sortable: false },
    ],
  }),
  watch: {
    options: {
      deep: true,
      handler() {
        this.load();
      },
    },
  },
  created() {
    this.load();
  },
  methods: {
    async load() {
      this.loading = true;
      this.error = "";
      try {
        const { page = 1, itemsPerPage = 20 } = this.options;
        const response = await apiClient.get("/purchase-invoices", {
          params: {
            page,
            limit: itemsPerPage,
            search: this.search || undefined,
            paymentStatus: this.filters.paymentStatus || undefined,
          },
        });
        this.invoices = response.data.data || [];
        this.pagination = response.data.pagination || {
          total: this.invoices.length,
        };
      } catch (e) {
        this.error =
          e.response?.data?.message || "Could not load purchase invoices.";
      } finally {
        this.loading = false;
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
    statusColor(v) {
      return (
        {
          PAID: "success",
          PARTIAL: "orange",
          UNPAID: "red",
          OVERPAID: "purple",
        }[v] || "grey"
      );
    },
  },
};
</script>
