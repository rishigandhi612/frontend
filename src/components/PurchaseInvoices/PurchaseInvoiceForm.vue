<template>
  <v-container fluid>
    <div class="d-flex align-center mb-4"><v-btn text to="/purchase-invoices"><v-icon left>mdi-arrow-left</v-icon>Invoices</v-btn><v-spacer/><h1>Register purchase invoice</h1><v-spacer/></div>
    <v-alert v-if="error" type="error" dismissible>{{ error }}<ul v-if="validationErrors.length"><li v-for="(e,i) in validationErrors" :key="i">{{ e }}</li></ul></v-alert>
    <v-form ref="form" v-model="valid" @submit.prevent="submit">
      <v-card class="mb-4"><v-card-title>Invoice details</v-card-title><v-card-text><v-row>
        <v-col cols="12" md="4"><v-autocomplete v-model="invoice.supplierId" :items="suppliers" item-text="name" item-value="id" label="Supplier *" :rules="[required]" /></v-col>
        <v-col cols="12" md="4"><v-text-field v-model="invoice.invoiceNumber" label="Supplier invoice number *" :rules="[required]" /></v-col>
        <v-col cols="12" md="2"><v-text-field v-model="invoice.invoiceDate" label="Invoice date *" type="date" :rules="[required]" /></v-col>
        <v-col cols="12" md="2"><v-text-field v-model="invoice.dueDate" label="Due date" type="date" /></v-col>
        <v-col cols="12" md="3"><v-text-field v-model="invoice.ewbNo" label="E-way bill number" /></v-col>
        <v-col cols="12" md="3"><v-text-field v-model="invoice.vehicleNumber" label="Vehicle number" /></v-col>
        <v-col cols="12" md="3"><v-select v-model="invoice.receiptStatus" :items="receiptStatuses" label="Receipt status" /></v-col>
        <v-col cols="12" md="3"><v-text-field v-model="invoice.attachmentUrl" label="Attachment URL" /></v-col>
        <v-col cols="12"><v-textarea v-model="invoice.notes" label="Notes" rows="2" /></v-col>
      </v-row></v-card-text></v-card>
      <v-card class="mb-4"><v-card-title>Line items <v-spacer/><v-btn small color="primary" @click="addItem"><v-icon left>mdi-plus</v-icon>Add item</v-btn></v-card-title>
        <v-card-text class="pb-0"><v-switch v-model="productlessMode" label="Create temporarily without assigning products" hint="Unassigned lines are saved without inventory. You can assign a product later from invoice details." persistent-hint /></v-card-text>
        <v-card-text v-for="(item,index) in invoice.items" :key="index" class="item-row">
          <v-row align="center"><v-col v-if="!productlessMode" cols="12" md="3"><v-autocomplete v-model="item.productId" :items="products" item-text="name" item-value="id" label="Product *" @change="productChanged(item)" /></v-col><v-col cols="12" :md="productlessMode ? 4 : 2"><v-text-field v-model="item.name" label="Line description *" /></v-col><v-col v-if="productlessMode" cols="6" md="1"><v-text-field v-model.number="item.gstRate" label="GST %" type="number" min="0" max="100" /></v-col><v-col cols="6" md="1"><v-text-field v-model="item.hsnCode" label="HSN" /></v-col><v-col cols="6" md="1"><v-text-field v-model="item.width" label="Width" type="number" /></v-col><v-col cols="6" md="1"><v-text-field v-model="item.micron" label="Micron" type="number" /></v-col><v-col cols="6" md="1"><v-text-field v-model="item.quantity" label="Quantity kg *" type="number" min="0.001" /></v-col><v-col cols="10" md="1"><v-text-field v-model="item.unitPrice" label="Rate *" type="number" min="0" /></v-col><v-col cols="2" md="1"><v-btn icon color="error" @click="removeItem(index)"><v-icon>mdi-delete</v-icon></v-btn></v-col></v-row>
          <div v-if="!productlessMode" class="roll-heading"><strong>Register all rolls for this line now (optional; total weight must match quantity)</strong><v-btn x-small text color="primary" @click="addRoll(item)"><v-icon left small>mdi-plus</v-icon>Add roll</v-btn></div>
          <v-row v-for="(roll,rIndex) in item.rolls" :key="rIndex" dense><v-col cols="6" md="3"><v-text-field v-model="roll.rollId" label="Roll ID *" dense /></v-col><v-col cols="6" md="2"><v-text-field v-model="roll.netWeight" label="Net weight kg *" type="number" dense /></v-col><v-col cols="6" md="2"><v-text-field v-model="roll.grossWeight" label="Gross weight kg" type="number" dense /></v-col><v-col cols="6" md="2"><v-text-field v-model="roll.mtr" label="Meters" type="number" dense /></v-col><v-col cols="6" md="2"><v-text-field v-model="roll.type" label="Type" dense /></v-col><v-col cols="1"><v-btn icon x-small color="error" @click="item.rolls.splice(rIndex,1)"><v-icon small>mdi-close</v-icon></v-btn></v-col></v-row>
        </v-card-text>
        <v-card-text v-if="!invoice.items.length" class="grey--text">Line items are optional. Add them now or register them later.</v-card-text>
      </v-card>
      <v-card class="mb-4"><v-card-title>Charges and tax</v-card-title><v-card-text><v-row><v-col cols="6" md="2"><v-text-field v-model.number="invoice.otherCharges" label="Other charges" type="number" min="0" /></v-col><v-col cols="6" md="2"><v-text-field v-model.number="invoice.discount" label="Discount" type="number" min="0" /></v-col><v-col v-if="isIntraState" cols="6" md="2"><v-text-field :value="gst.cgst" label="CGST (auto)" readonly /></v-col><v-col v-if="isIntraState" cols="6" md="2"><v-text-field :value="gst.sgst" label="SGST (auto)" readonly /></v-col><v-col v-else cols="6" md="2"><v-text-field :value="gst.igst" label="IGST (auto)" readonly /></v-col><v-col cols="6" md="2"><v-text-field v-model.number="invoice.roundOff" label="Round off" type="number" step="0.01" /></v-col><v-col cols="12" md="4" class="d-flex align-center justify-end"><div class="text-h6">Estimated total <strong>₹{{ money(grandTotal) }}</strong></div></v-col></v-row><div class="caption grey--text">Tax is calculated from each product’s GST rate and supplier state (Maharashtra uses CGST + SGST; other states use IGST).</div></v-card-text></v-card>
      <div class="d-flex justify-end"><v-btn text to="/purchase-invoices" class="mr-2">Cancel</v-btn><v-btn type="submit" color="primary" :loading="saving" :disabled="!valid">Register invoice</v-btn></div>
    </v-form>
  </v-container>
</template>

<script>
import apiClient from "@/store/apiClient";
const blankItem = () => ({ productId: "", name: "", hsnCode: "", width: "", micron: "", quantity: "", unitPrice: "", gstRate: 18, rolls: [] });
export default {
  name: "PurchaseInvoiceForm",
  data: () => ({ suppliers: [], products: [], valid: false, saving: false, productlessMode: false, error: "", validationErrors: [], required: v => !!v || "Required", receiptStatuses: ["PENDING", "IN_TRANSIT", "RECEIVED", "CANCELLED"], invoice: { supplierId:"", invoiceNumber:"", invoiceDate:new Date().toISOString().slice(0,10), dueDate:"", ewbNo:"", vehicleNumber:"", attachmentUrl:"", notes:"", receiptStatus:"PENDING", otherCharges:0, discount:0, roundOff:0, items:[] } }),
  computed: {
    subTotal() { return this.invoice.items.reduce((sum,it) => sum + Number(it.quantity || 0) * Number(it.unitPrice || 0), 0); },
    selectedSupplier() { return this.suppliers.find(s => s.id === this.invoice.supplierId || s._id === this.invoice.supplierId); },
    isIntraState() { const gstin=String(this.selectedSupplier?.gstin || ""); return !gstin || gstin.slice(0,2) === "27"; },
    gst() { const tax=this.invoice.items.reduce((sum,it) => { const base=Number(it.quantity||0)*Number(it.unitPrice||0); const p=this.products.find(x=>x.id===it.productId || x._id===it.productId); const rate=this.productlessMode?Number(it.gstRate||0):(p && p.gst_rate !== undefined && p.gst_rate !== null && p.gst_rate !== "" ? Number(p.gst_rate) : 18); return sum + base * rate / 100; },0); const rounded=Math.round((tax+Number.EPSILON)*100)/100; if(this.isIntraState) { const cgst=Math.round((rounded/2+Number.EPSILON)*100)/100; return { cgst, sgst:Math.round((rounded-cgst+Number.EPSILON)*100)/100, igst:0 }; } return { cgst:0, sgst:0, igst:rounded }; },
    grandTotal() { const x=this.invoice; return this.subTotal+Number(x.otherCharges||0)-Number(x.discount||0)+this.gst.cgst+this.gst.sgst+this.gst.igst+Number(x.roundOff||0); },
  },
  watch: { productlessMode(enabled) { if (enabled) this.invoice.items.forEach(item => { item.productId=""; item.rolls=[]; if(!item.name) item.name="Unassigned item"; }); } },
  async created() { try { const [s,p]=await Promise.all([apiClient.get("/suppliers"),apiClient.get("/product")]); this.suppliers=s.data.data || []; this.products=(p.data.data || []).map(product => ({...product,id:product.id||product._id})); } catch(e) { this.error=e.response?.data?.message || "Could not load suppliers and products."; } },
  methods: {
    addItem() { this.invoice.items.push(blankItem()); }, removeItem(i) { this.invoice.items.splice(i,1); }, addRoll(item) { item.rolls.push({ rollId:"",netWeight:"",grossWeight:"",mtr:"",type:"" }); },
    productChanged(item) { const p=this.products.find(x=>x.id===item.productId || x._id===item.productId); if(p) { item.name=p.name || ""; item.hsnCode=p.hsn_code || p.hsnCode || ""; item.gstRate=p.gst_rate || 18; } },
    money(n) { return Number(n || 0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}); },
    async submit() { if(!this.$refs.form.validate()) return; const incomplete=this.invoice.items.some(i=>(!this.productlessMode&&!i.productId) || !i.name || Number(i.quantity)<=0 || i.unitPrice==="" || Number(i.unitPrice)<0); if(incomplete) { this.error="Complete each line item with a description, positive quantity, and valid rate; select a product unless productless mode is enabled."; return; } this.error=""; this.validationErrors=[]; this.saving=true; try { const payload={...this.invoice,...this.gst,dueDate:this.invoice.dueDate || null,items:this.invoice.items.map(i=>({...i,productId:this.productlessMode?undefined:i.productId,quantity:Number(i.quantity),unitPrice:Number(i.unitPrice),width:i.width === "" ? undefined : Number(i.width),micron:i.micron === "" ? undefined : Number(i.micron),rolls:this.productlessMode?[]:i.rolls.filter(r=>r.rollId || r.netWeight).map(r=>({...r,netWeight:Number(r.netWeight),grossWeight:r.grossWeight === "" ? undefined : Number(r.grossWeight),mtr:r.mtr === "" ? undefined : Number(r.mtr)}))}))}; const response=await apiClient.post("/purchase-invoices",payload); const invoice=response.data.data; this.$router.replace(`/purchase-invoices/${invoice.id}`); } catch(e) { this.error=e.response?.data?.message || "Could not register invoice."; this.validationErrors=e.response?.data?.errors || []; } finally { this.saving=false; } },
  },
};
</script>

<style scoped>.item-row + .item-row{border-top:1px solid #eee}.roll-heading{display:flex;align-items:center;gap:12px;margin:4px 0 8px 12px}</style>
