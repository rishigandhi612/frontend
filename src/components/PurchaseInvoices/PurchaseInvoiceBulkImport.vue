<template>
  <v-container fluid>
    <div class="d-flex align-center mb-4">
      <v-btn text to="/purchase-invoices"
        ><v-icon left>mdi-arrow-left</v-icon>Invoices</v-btn
      >
      <v-spacer />
      <h1>Import purchase invoices</h1>
      <v-spacer />
    </div>
    <v-alert type="info" text>
      Import a GSTR-style supplier statement. Supplier GSTIN is used as the
      primary match. For multi-line invoices, repeat the invoice number and
      GSTIN on each row, add one product line per row, and enter invoice-level
      totals and tax amounts only on the first row. If the file has no product
      lines, you can import it temporarily without a product; it will create a
      summary line without adding stock, and you can assign a product from
      invoice details later. Add product, quantity, unit price, and optional
      inventory roll columns to register real line items and stock.
    </v-alert>
    <v-alert v-if="metadataNotice" type="warning" text>
      The current API stores invoice totals and notes, but has no dedicated
      fields for cess, place of supply, reverse charge, GSTR filing details, ITC
      reason, or IRN. These source values are retained in invoice notes; cess is
      included in the invoice total adjustment.
    </v-alert>
    <v-card class="mb-4">
      <v-card-text>
        <v-row align="center">
          <v-col cols="12" md="5"
            ><v-file-input
              v-model="file"
              accept=".xlsx,.xls,.csv"
              label="Choose GSTR Excel or CSV file"
              prepend-icon="mdi-file-excel"
              show-size
              hide-details
              @change="readFile"
          /></v-col>
          <v-col cols="12" md="5"
            ><v-autocomplete
              v-model="defaultProductId"
              :items="products"
              item-text="name"
              item-value="id"
              label="Fallback product (optional)"
              clearable
              hint="Used only when the file has no Product Name column"
              persistent-hint
          /></v-col>
          <v-col cols="12" md="2"
            ><v-btn outlined color="primary" @click="downloadTemplate"
              ><v-icon left>mdi-download</v-icon>Template</v-btn
            ></v-col
          >
        </v-row>
        <v-switch
          v-model="allowUnassigned"
          label="Allow invoices without a product assignment"
          hide-details
          class="mt-2"
        />
      </v-card-text>
    </v-card>
    <v-alert v-if="parseError" type="error">{{ parseError }}</v-alert>
    <v-card v-if="groups.length" class="mb-4">
      <v-card-title
        >Review import <v-spacer /><v-chip color="success" class="mr-2"
          >{{ readyCount }} ready</v-chip
        ><v-chip v-if="invalidCount" color="error" dark
          >{{ invalidCount }} needs attention</v-chip
        ></v-card-title
      >
      <v-card-text
        >{{ groups.length }} invoices found across {{ sourceRows }} rows.
        Confirm every supplier and fallback product before
        importing.</v-card-text
      >
      <v-data-table
        :headers="headers"
        :items="groups"
        item-key="key"
        :items-per-page="10"
      >
        <template v-slot:[`item.state`]="{ item }"
          ><v-chip
            small
            :color="
              item.errors.length ? 'error' : item.imported ? 'blue' : 'success'
            "
            dark
            >{{
              item.errors.length
                ? "Check"
                : item.imported
                ? "Imported"
                : "Ready"
            }}</v-chip
          >
          <div
            v-for="(e, i) in item.errors"
            :key="i"
            class="error--text caption"
          >
            {{ e }}
          </div></template
        >
        <template v-slot:[`item.total`]="{ item }"
          >₹{{ money(item.invoiceValue || item.estimatedTotal) }}</template
        >
        <template v-slot:[`item.supplier`]="{ item }"
          ><div>{{ item.supplierName || "—" }}</div>
          <div class="caption">{{ item.supplierGstin }}</div></template
        >
      </v-data-table>
      <v-card-actions
        ><v-spacer /><v-btn
          color="primary"
          :disabled="!readyCount || importing"
          :loading="importing"
          @click="importInvoices"
          >Import {{ readyCount }} invoices</v-btn
        ></v-card-actions
      >
    </v-card>
    <v-card v-if="results.length">
      <v-card-title>Import results</v-card-title>
      <v-list dense
        ><v-list-item v-for="(result, i) in results" :key="i"
          ><v-list-item-icon
            ><v-icon :color="result.ok ? 'success' : 'error'">{{
              result.ok ? "mdi-check-circle" : "mdi-alert-circle"
            }}</v-icon></v-list-item-icon
          ><v-list-item-content
            ><v-list-item-title
              >{{ result.invoiceNumber }} —
              {{ result.ok ? "Imported" : "Failed" }}</v-list-item-title
            ><v-list-item-subtitle>{{
              result.message
            }}</v-list-item-subtitle></v-list-item-content
          ></v-list-item
        ></v-list
      >
    </v-card>
  </v-container>
</template>

<script>
import * as XLSX from "xlsx";
import apiClient from "@/store/apiClient";

const normalize = (value) =>
  String(value == null ? "" : value)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const aliases = {
  supplierGstin: ["gstinofsupplier", "suppliergstin", "gstin"],
  supplierName: ["tradelegalname", "suppliername", "tradename", "legalname"],
  invoiceNumber: ["invoicenumber", "supplierinvoicenumber", "documentnumber"],
  invoiceDate: ["invoicedate", "documentdate"],
  invoiceValue: ["invoicevalue", "totalinvoicevalue"],
  taxableValue: ["taxablevalue", "taxableamount"],
  igst: ["integratedtax", "integratedtaxamount", "igst"],
  cgst: ["centraltax", "centraltaxamount", "cgst"],
  sgst: ["stateuttax", "stateutax", "stateuttaxamount", "sgst"],
  cess: ["cess", "cessamount"],
  placeOfSupply: ["placeofsupply"],
  reverseCharge: ["supplyattractreversecharge", "reversecharge"],
  filingPeriod: [
    "gstr11aiffgstr5period",
    "gstr1gstr1aiffgstr5period",
    "gstr1period",
    "filingperiod",
    "returnperiod",
  ],
  filingDate: [
    "gstr11aiffgstr5filingdate",
    "gstr1gstr1aiffgstr5filingdate",
    "gstr1filingdate",
    "filingdate",
  ],
  itcAvailability: ["itcavailability", "itcavailable"],
  reason: ["reason"],
  taxRate: ["applicableoftaxrate", "applicabletaxrate", "taxrate"],
  source: ["source"],
  irn: ["irn"],
  irnDate: ["irndate"],
  invoiceType: ["invoicetype"],
  productName: ["productname", "itemname"],
  quantity: ["quantity", "qty", "netweight"],
  unitPrice: ["unitprice", "rate", "price"],
  hsnCode: ["hsncode", "hsn"],
  width: ["width"],
  micron: ["micron"],
  rollId: ["batchnumber", "rollid", "batchno"],
  grossWeight: ["grossweight"],
  mtr: ["length", "mtr", "meters"],
  rollType: ["type", "rolltype"],
};
const templateHeaders = [
  "GSTIN of supplier",
  "Trade/Legal name",
  "Invoice number",
  "Invoice type",
  "Invoice Date",
  "Invoice Value(₹)",
  "Place of supply",
  "Supply Attract Reverse Charge",
  "Taxable Value (₹)",
  "Integrated Tax(₹)",
  "Central Tax(₹)",
  "State/UT Tax(₹)",
  "Cess(₹)",
  "GSTR Filing Period",
  "GSTR Filing Date",
  "ITC Availability",
  "Reason",
  "Applicable % of Tax Rate",
  "Source",
  "IRN",
  "IRN Date",
  "Product Name (optional)",
  "Quantity (optional)",
  "Unit Price (optional)",
  "HSN Code",
  "Batch Number",
  "Type",
  "Width",
  "Micron",
  "Gross Weight",
  "Net Weight",
  "Length",
];
const clean = (value) => String(value == null ? "" : value).trim();
const numberOrNull = (value) =>
  clean(value) === ""
    ? null
    : Number(String(value).replace(/,/g, "").replace(/[₹%]/g, ""));
const groupedHeaders = [
  "GSTIN of supplier",
  "Trade/Legal name",
  "Invoice Details",
  "Invoice Details",
  "Invoice Details",
  "Invoice Details",
  "Place of supply",
  "Supply Attract Reverse Charge",
  "Taxable Value (₹)",
  "Tax Amount",
  "Tax Amount",
  "Tax Amount",
  "Tax Amount",
  "GSTR-1/1A/IFF/GSTR-5 Period",
  "GSTR-1/1A/IFF/GSTR-5 Filing Date",
  "ITC Availability",
  "Reason",
  "Applicable % of Tax Rate",
  "Source",
  "IRN",
  "IRN Date",
  "Additional Item Details",
  "Additional Item Details",
  "Additional Item Details",
  "Additional Item Details",
  "Inventory Register",
  "Inventory Register",
  "Inventory Register",
  "Inventory Register",
  "Inventory Register",
  "Inventory Register",
  "Inventory Register",
];

export default {
  name: "PurchaseInvoiceBulkImport",
  data: () => ({
    file: null,
    suppliers: [],
    products: [],
    defaultProductId: null,
    allowUnassigned: true,
    groups: [],
    sourceRows: 0,
    rawRows: [],
    parseError: "",
    importing: false,
    results: [],
    metadataNotice: true,
    headers: [
      { text: "Invoice #", value: "invoiceNumber" },
      { text: "Supplier / GSTIN", value: "supplier" },
      { text: "Date", value: "invoiceDate" },
      { text: "Rows", value: "itemCount" },
      { text: "Invoice value", value: "total" },
      { text: "Review", value: "state", sortable: false },
    ],
  }),
  computed: {
    readyCount() {
      return this.groups.filter((g) => !g.errors.length && !g.imported).length;
    },
    invalidCount() {
      return this.groups.filter((g) => g.errors.length).length;
    },
  },
  watch: {
    defaultProductId() {
      if (this.rawRows.length) this.groups = this.groupRows(this.rawRows);
    },
    allowUnassigned() {
      if (this.rawRows.length) this.groups = this.groupRows(this.rawRows);
    },
  },
  async created() {
    try {
      const [s, p] = await Promise.all([
        apiClient.get("/suppliers"),
        apiClient.get("/product"),
      ]);
      this.suppliers = s.data.data || [];
      this.products = (p.data.data || []).map((product) => ({
        ...product,
        id: product.id || product._id,
      }));
    } catch (e) {
      this.parseError =
        e.response?.data?.message || "Could not load suppliers and products.";
    }
  },
  methods: {
    downloadTemplate() {
      const sample = [
        groupedHeaders,
        templateHeaders,
        [
          "27ABCDE1234F1Z5",
          "Example Supplier",
          "SUP-INV-001",
          "Regular",
          "2026-04-15",
          1180,
          "Maharashtra",
          "No",
          1000,
          0,
          90,
          90,
          0,
          "Apr-2026",
          "2026-05-11",
          "Available",
          "",
          18,
          "GSTR-2B",
          "",
          "",
          "Product name",
          10,
          100,
          "",
          "",
          "film",
          "",
          "",
          "",
          "",
          "",
        ],
      ];
      const ws = XLSX.utils.aoa_to_sheet(sample);
      ws["!cols"] = templateHeaders.map((h) => ({
        wch: Math.max(h.length + 2, 16),
      }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "GSTR Purchase Import");
      XLSX.writeFile(wb, "purchase-invoice-gstr-import.xlsx");
    },
    resolveHeader(value) {
      const key = normalize(value);
      for (const [field, options] of Object.entries(aliases))
        if (
          options.some(
            (alias) =>
              key === alias || (alias.length > 8 && key.includes(alias)),
          )
        )
          return field;
      return null;
    },
    findHeaderRow(matrix) {
      let best = { index: -1, map: {}, score: 0 };
      for (let i = 0; i < Math.min(matrix.length, 12); i++) {
        const map = {};
        (matrix[i] || []).forEach((cell, col) => {
          const child = matrix[i + 1]?.[col];
          const field =
            this.resolveHeader(`${clean(cell)} ${clean(child)}`) ||
            this.resolveHeader(cell) ||
            this.resolveHeader(child);
          if (field && map[field] === undefined) map[field] = col;
        });
        const score = Object.keys(map).length;
        if (score > best.score) best = { index: i, map, score };
      }
      if (best.score < 3)
        throw new Error(
          "Could not identify the GSTR invoice headers. Use the provided template.",
        );
      const hasChildHeaders = (matrix[best.index + 1] || []).some((cell) =>
        this.resolveHeader(cell),
      );
      return { ...best, dataStart: best.index + (hasChildHeaders ? 2 : 1) };
    },
    parseDate(value) {
      if (value instanceof Date && !Number.isNaN(value.getTime()))
        return value.toISOString().slice(0, 10);
      const text = clean(value);
      if (!text) return "";
      if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
      const dayFirst = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
      if (dayFirst)
        return `${dayFirst[3]}-${dayFirst[2].padStart(
          2,
          "0",
        )}-${dayFirst[1].padStart(2, "0")}`;
      const parsed = new Date(text);
      return Number.isNaN(parsed.getTime())
        ? ""
        : parsed.toISOString().slice(0, 10);
    },
    async readFile(file) {
      this.groups = [];
      this.results = [];
      this.rawRows = [];
      this.parseError = "";
      if (!file) return;
      try {
        const workbook = XLSX.read(await file.arrayBuffer(), {
          type: "array",
          cellDates: true,
        });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const matrix = XLSX.utils.sheet_to_json(sheet, {
          header: 1,
          defval: "",
          raw: true,
        });
        const header = this.findHeaderRow(matrix);
        const rows = matrix
          .slice(header.dataStart)
          .filter((row) => row.some((cell) => clean(cell)))
          .map((cells, index) => {
            const record = { _row: header.dataStart + index + 1 };
            Object.entries(header.map).forEach(([field, column]) => {
              record[field] = cells[column];
            });
            return record;
          });
        if (!rows.length)
          throw new Error("The selected worksheet has no invoice data rows.");
        this.sourceRows = rows.length;
        this.rawRows = rows;
        this.groups = this.groupRows(rows);
      } catch (e) {
        this.parseError = e.message || "Could not read the workbook.";
      }
    },
    findSupplier(row) {
      const gstin = normalize(row.supplierGstin);
      if (gstin)
        return this.suppliers.find((s) => normalize(s.gstin) === gstin) || null;
      const name = clean(row.supplierName).toLowerCase();
      return name
        ? this.suppliers.find((s) => clean(s.name).toLowerCase() === name) ||
            null
        : null;
    },
    findProduct(name) {
      const normalized = clean(name).toLowerCase();
      return (
        this.products.find((p) => clean(p.name).toLowerCase() === normalized) ||
        null
      );
    },
    statementNotes(row) {
      const entries = [
        ["Supplier GSTIN", row.supplierGstin],
        ["Invoice type", row.invoiceType],
        ["Place of supply", row.placeOfSupply],
        ["Reverse charge", row.reverseCharge],
        ["Cess", row.cess],
        ["GSTR period", row.filingPeriod],
        ["GSTR filing date", row.filingDate],
        ["ITC availability", row.itcAvailability],
        ["ITC reason", row.reason],
        ["Applicable tax rate", row.taxRate],
        ["Source", row.source],
        ["IRN", row.irn],
        ["IRN date", row.irnDate],
      ].filter(([, value]) => clean(value) !== "");
      return entries
        .map(([label, value]) => `${label}: ${clean(value)}`)
        .join("; ");
    },
    groupRows(rows) {
      const byInvoice = new Map();
      rows.forEach((row) => {
        const invoiceNumber = clean(row.invoiceNumber);
        const supplierGstin = clean(row.supplierGstin).toUpperCase();
        const supplierName = clean(row.supplierName);
        const key = `${normalize(supplierGstin || supplierName)}::${normalize(
          invoiceNumber,
        )}`;
        if (!byInvoice.has(key))
          byInvoice.set(key, {
            key,
            invoiceNumber,
            supplierGstin,
            supplierName,
            invoiceDate: this.parseDate(row.invoiceDate),
            invoiceValue: numberOrNull(row.invoiceValue),
            taxableValue: 0,
            tax: { igst: 0, cgst: 0, sgst: 0 },
            cess: 0,
            placeOfSupply: row.placeOfSupply,
            reverseCharge: row.reverseCharge,
            filingPeriod: row.filingPeriod,
            filingDate: row.filingDate,
            itcAvailability: row.itcAvailability,
            reason: row.reason,
            taxRate: row.taxRate,
            source: row.source,
            irn: row.irn,
            irnDate: row.irnDate,
            invoiceType: row.invoiceType,
            items: [],
            errors: [],
            rows: [],
            imported: false,
          });
        const group = byInvoice.get(key);
        group.rows.push(row);
        const taxable = numberOrNull(row.taxableValue);
        if (taxable !== null && Number.isFinite(taxable))
          group.taxableValue += taxable;
        ["igst", "cgst", "sgst"].forEach((field) => {
          const amount = numberOrNull(row[field]);
          if (amount !== null && Number.isFinite(amount))
            group.tax[field] += amount;
        });
        const cess = numberOrNull(row.cess);
        if (cess !== null && Number.isFinite(cess)) group.cess += cess;
        const productName = clean(row.productName);
        const product = productName
          ? this.findProduct(productName)
          : this.products.find((p) => p.id === this.defaultProductId);
        if (productName && !product) {
          group.errors.push(
            `Row ${row._row}: product “${productName}” does not match a product.`,
          );
          return;
        }
        if (!product && !this.allowUnassigned) {
          group.errors.push(
            `Row ${row._row}: select a fallback product or allow unassigned invoices.`,
          );
          return;
        }
        const explicitQty = numberOrNull(row.quantity);
        const qty = explicitQty !== null ? explicitQty : 1;
        const suppliedRate = numberOrNull(row.unitPrice);
        const value = numberOrNull(row.taxableValue);
        const rate =
          suppliedRate !== null
            ? suppliedRate
            : value !== null && qty
            ? value / qty
            : null;
        if (!(qty > 0) || rate === null || !Number.isFinite(rate) || rate < 0) {
          group.errors.push(
            `Row ${row._row}: taxable value or a valid quantity and unit price is required.`,
          );
          return;
        }
        const item = {
          ...(product ? { productId: product.id } : {}),
          name:
            productName ||
            (product
              ? `GSTR import summary — ${product.name}`
              : "Unassigned historical invoice line"),
          hsnCode:
            clean(row.hsnCode) || product?.hsn_code || product?.hsnCode || null,
          quantity: qty,
          unitPrice: rate,
          rolls: [],
        };
        const rollId = clean(row.rollId),
          netWeight = numberOrNull(row.quantity) ?? numberOrNull(row.netWeight);
        if (rollId || netWeight !== null) {
          if (!rollId || !(netWeight > 0))
            group.errors.push(
              `Row ${row._row}: inventory roll ID and positive net weight are both required.`,
            );
          else if (!product)
            group.errors.push(
              `Row ${row._row}: assign a product before importing inventory rolls.`,
            );
          else {
            item.quantity = item.quantity || netWeight;
            item.rolls.push({
              rollId,
              netWeight,
              grossWeight: numberOrNull(row.grossWeight) || undefined,
              width: numberOrNull(row.width) || undefined,
              micron: numberOrNull(row.micron) || undefined,
              mtr: numberOrNull(row.mtr) || undefined,
              type: clean(row.rollType) || undefined,
            });
          }
        }
        group.items.push(item);
      });
      return Array.from(byInvoice.values()).map((group) => {
        group.supplier = this.findSupplier({
          supplierGstin: group.supplierGstin,
          supplierName: group.supplierName,
        });
        if (!group.invoiceNumber)
          group.errors.push("Invoice number is required.");
        if (!group.supplier)
          group.errors.push(
            group.supplierGstin
              ? `No supplier matches GSTIN ${group.supplierGstin}.`
              : `No supplier matches “${
                  group.supplierName || "(blank)"
                }”. Add the supplier with this GSTIN first.`,
          );
        if (!group.invoiceDate)
          group.errors.push("A valid invoice date is required.");
        if (!group.items.length)
          group.errors.push("At least one valid item row is required.");
        if (
          group.rows.some(
            (row) =>
              clean(row.supplierGstin).toUpperCase() !== group.supplierGstin ||
              clean(row.invoiceNumber) !== group.invoiceNumber,
          )
        )
          group.errors.push(
            "Invoice rows have inconsistent supplier GSTIN or invoice number.",
          );
        const itemTotal = group.items.reduce(
          (sum, item) => sum + item.quantity * item.unitPrice,
          0,
        );
        group.estimatedTotal =
          group.invoiceValue !== null
            ? group.invoiceValue
            : itemTotal +
              group.tax.igst +
              group.tax.cgst +
              group.tax.sgst +
              group.cess;
        group.itemCount = group.items.length;
        group.notes = group.rows
          .map((row) => this.statementNotes(row))
          .filter(Boolean)
          .join(" | ");
        group.roundOff =
          group.invoiceValue !== null
            ? group.invoiceValue -
              itemTotal -
              group.tax.igst -
              group.tax.cgst -
              group.tax.sgst
            : group.cess;
        return group;
      });
    },
    async importInvoices() {
      const ready = this.groups.filter(
        (group) => !group.errors.length && !group.imported,
      );
      if (!ready.length) return;
      this.importing = true;
      this.results = [];
      for (const group of ready) {
        try {
          const payload = {
            invoiceNumber: group.invoiceNumber,
            supplierId: group.supplier.id || group.supplier._id,
            invoiceDate: group.invoiceDate,
            otherCharges: 0,
            discount: 0,
            roundOff: group.roundOff,
            ...group.tax,
            notes: group.notes || undefined,
            items: group.items,
          };
          const response = await apiClient.post("/purchase-invoices", payload);
          group.imported = true;
          this.results.push({
            invoiceNumber: group.invoiceNumber,
            ok: true,
            message: `Created ${response.data.data?.id || ""}`,
          });
        } catch (e) {
          this.results.push({
            invoiceNumber: group.invoiceNumber,
            ok: false,
            message:
              e.response?.data?.errors?.join("; ") ||
              e.response?.data?.message ||
              "Request failed.",
          });
        }
      }
      this.importing = false;
    },
    money(value) {
      return Number(value || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    },
  },
};
</script>
