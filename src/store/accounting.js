// src/store/accounting.js

import apiClient from "./apiClient"; // Import the Axios instance

const state = {
  receipts: [],
  receiptDetail: null,
  loading: false,
  customerBills: [],
  customerBillsSummary: {},
  customerBillsCustomer: {},
  loadingBills: false,
  loadingState: {
    createReceipt: false,
    createCreditNote: false,
    fetchBills: false,
  },
  openingBalance: {},
  pendingReceiptPrefill: null,
};
const getters = {
  allReceipts: (state) => state.receipts,
  receiptDetail: (state) => state.receiptDetail,
  isLoading: (state) => state.loading,
  customerBills: (state) => state.customerBills,
  customerBillsSummary: (state) => state.customerBillsSummary,
  customerBillsCustomer: (state) => state.customerBillsCustomer,
  isLoadingBills: (state) => state.loadingBills,
  getLoadingState: (state) => state.loadingState,
  getOpeningBalance: (state) => state.openingBalance,
  pendingReceiptPrefill: (state) => state.pendingReceiptPrefill,
};

const actions = {
  async fetchCustomerBills({ commit }, customerId) {
    commit("SET_LOADING_BILLS", true);
    try {
      const response = await apiClient.get(
        `/accounting/customers/${customerId}/bills`,
      );
      commit("SET_CUSTOMER_BILLS_RESPONSE", response.data || {});
    } catch (error) {
      console.error("Error fetching customer bills:", error);
      throw error;
    } finally {
      commit("SET_LOADING_BILLS", false);
    }
  },

  async createReceipt({ commit }, receiptData) {
    commit("SET_LOADING_STATE", { type: "createReceipt", value: true });
    try {
      const response = await apiClient.post(
        "/accounting/receipts",
        receiptData,
      );
      if (response.data.success) {
        commit("ADD_RECEIPT", response.data.data);
        return response.data.data;
      } else {
        throw new Error("Failed to create receipt");
      }
    } catch (error) {
      console.error("Error creating receipt:", error);
      throw error;
    } finally {
      commit("SET_LOADING_STATE", { type: "createReceipt", value: false });
    }
  },

  async recordCreditNote({ commit }, creditNoteData) {
    commit("SET_LOADING_STATE", { type: "createCreditNote", value: true });
    try {
      const response = await apiClient.post(
        "/accounting/creditNote",
        creditNoteData,
      );
      if (!response.data?.success) {
        throw new Error(response.data?.message || "Failed to record credit note");
      }
      return response.data.data;
    } catch (error) {
      console.error("Error recording credit note:", error);
      throw error;
    } finally {
      commit("SET_LOADING_STATE", { type: "createCreditNote", value: false });
    }
  },

  async fetchReceipts({ commit }) {
    commit("SET_LOADING", true);
    try {
      const response = await apiClient.get("/accounting/receipts");
      commit("SET_RECEIPTS", response.data.data || []);
    } catch (error) {
      console.error("Error fetching receipts:", error);
      throw error;
    } finally {
      commit("SET_LOADING", false);
    }
  },

  async fetchReceiptDetail({ commit }, receiptId) {
    try {
      const response = await apiClient.get(`/accounting/receipts/${receiptId}`);
      if (response.data.success) {
        commit("SET_RECEIPT_DETAIL", response.data.data);
        return response.data.data; // ✅ return it
      } else {
        throw new Error("Failed to fetch receipt details");
      }
    } catch (error) {
      console.error("Error fetching receipt detail:", error);
      throw error;
    }
  },
  async addOpeningBalance(
    { commit },
    { customerId, amount, asOfDate, narration },
  ) {
    try {
      const response = await apiClient.post(`/accounting/opening-balances`, {
        customerId: customerId,
        amount: amount,
        asOfDate: asOfDate,
        narration: narration,
      });
      if (response.data.success) {
        commit("SET_OPENING_BALANCE", response.data.data);
        // Optionally, you can fetch the updated bills after adding the opening balance
        await this.dispatch("accounting/fetchCustomerBills", customerId);
      } else {
        throw new Error("Failed to add opening balance");
      }
    } catch (error) {
      console.error("Error adding opening balance:", error);
      throw error;
    }
  },
  async updateReceipt({ commit }, { pathId, payload }) {
    commit("SET_LOADING_STATE", { type: "createReceipt", value: true });
    try {
      const response = await apiClient.put(
        `/accounting/receipts/${pathId}`,
        payload,
      );
      if (response.data.success) {
        commit("SET_RECEIPT_DETAIL", response.data.data);
        return response.data.data;
      } else {
        throw new Error("Failed to update receipt");
      }
    } catch (error) {
      console.error("Error updating receipt:", error);
      throw error;
    } finally {
      commit("SET_LOADING_STATE", { type: "createReceipt", value: false });
    }
  },

  // Add multiple opening balances by queuing single requests sequentially
  async addOpeningBalances({ dispatch }, openingBalances) {
    try {
      const results = [];
      for (const ob of openingBalances) {
        // Dispatch the single-item action which posts to /accounting/opening-balance
        const res = await dispatch("addOpeningBalance", ob);
        results.push(res);
      }
      return results;
    } catch (error) {
      console.error("Error adding opening balances:", error);
      throw error;
    }
  },
  async deleteReceipt({ commit }, receiptId) {
    commit("SET_LOADING_STATE", { type: "createReceipt", value: true });
    try {
      const response = await apiClient.delete(
        `/accounting/receipts/${receiptId}`,
      );
      if (response.data.success) {
        // Optionally, you can remove the deleted receipt from the state
        commit(
          "SET_RECEIPTS",
          state.receipts.filter((r) => r.id !== receiptId),
        );
        return response.data;
      } else {
        throw new Error("Failed to delete receipt");
      }
    } catch (error) {
      console.error("Error deleting receipt:", error);
      throw error;
    } finally {
      commit("SET_LOADING_STATE", { type: "createReceipt", value: false });
    }
  },
};

const mutations = {
  SET_RECEIPTS(state, receipts) {
    state.receipts = receipts;
  },
  SET_OPENING_BALANCE(state, openingBalance) {
    // This mutation can be used to update the state with the new opening balance if needed
    // For example, you might want to add it to the customerBills or keep it in a separate state variable
    // Here, we will just log it for demonstration purposes
    state.openingBalance = openingBalance; // You can choose to store it in the state if needed
    console.log("New opening balance added:", openingBalance);
  },
  SET_RECEIPT_DETAIL(state, receipt) {
    state.receiptDetail = receipt;
  },

  ADD_RECEIPT(state, receipt) {
    state.receipts.push(receipt);
  },

  SET_LOADING(state, loading) {
    state.loading = loading;
  },

  SET_CUSTOMER_BILLS_RESPONSE(state, payload) {
    state.customerBills = payload?.data || [];
    state.customerBillsSummary = payload?.summary || {};
    state.customerBillsCustomer = payload?.customer || {};
  },

  SET_LOADING_BILLS(state, loading) {
    state.loadingBills = loading;
  },

  SET_LOADING_STATE(state, { type, value }) {
    state.loadingState[type] = value;
  },

  CLEAR_CUSTOMER_BILLS(state) {
    state.customerBills = [];
    state.customerBillsSummary = {};
    state.customerBillsCustomer = {};
  },
  SET_PENDING_RECEIPT_PREFILL(state, prefill) {
    state.pendingReceiptPrefill = prefill;
  },

  CLEAR_PENDING_RECEIPT_PREFILL(state) {
    state.pendingReceiptPrefill = null;
  },
};

export default {
  namespaced: true,
  state,
  getters,
  actions,
  mutations,
};
