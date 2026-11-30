import { supabase } from "@/integrations/supabase/client";
import { devConsole } from "@/utils/consoleCleanup";

export interface WalletBalance {
  currency: string;
  available: number;
  reserved: number;
  total: number;
}

export interface WalletTransaction {
  id: string;
  type: 'deposit' | 'withdrawal' | 'trade' | 'fee';
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed';
  description: string;
  createdAt: string;
}

export class WalletService {
  static async getWalletBalances(userId: string): Promise<WalletBalance[]> {
    try {
      // Get real wallet balances
      const { data: wallets, error: walletsError } = await supabase
        .from("wallets")
        .select("currency, available_balance, reserved_balance, total_balance")
        .eq("user_id", userId);

      if (walletsError) throw walletsError;

      // Get portfolio positions for additional crypto balances
      const { data: positions } = await supabase
        .from("portfolio")
        .select("symbol, shares")
        .eq("user_id", userId);

      // Get pending orders to calculate reserved amounts
      const { data: pendingOrders } = await supabase
        .from("orders")
        .select("symbol, quantity, price, side")
        .eq("user_id", userId)
        .eq("status", "pending");

      const balances: WalletBalance[] = [];

      // Add real wallet balances
      if (wallets) {
        for (const wallet of wallets) {
          balances.push({
            currency: wallet.currency,
            available: wallet.available_balance,
            reserved: wallet.reserved_balance,
            total: wallet.total_balance
          });
        }
      }

      // Add crypto balances from portfolio
      if (positions) {
        for (const position of positions) {
          // Skip if we already have this currency in wallets
          if (balances.find(b => b.currency === position.symbol)) continue;

          const reserved = pendingOrders
            ?.filter(order => order.symbol === position.symbol && order.side === 'sell')
            .reduce((sum, order) => sum + order.quantity, 0) || 0;

          balances.push({
            currency: position.symbol,
            available: Math.max(0, position.shares - reserved),
            reserved,
            total: position.shares
          });
        }
      }

      return balances;
    } catch (error) {
      devConsole.error("Error fetching wallet balances:", error);
      return [];
    }
  }

  static async getTransactionHistory(
    userId: string, 
    limit: number = 50, 
    offset: number = 0
  ): Promise<WalletTransaction[]> {
    try {
      // Fetch trades and transactions in parallel
      const [tradesResult, transactionsResult] = await Promise.all([
        supabase
          .from("trades")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .range(offset, offset + Math.floor(limit / 2) - 1),
        supabase
          .from("transactions")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .range(offset, offset + Math.floor(limit / 2) - 1)
      ]);

      const trades = tradesResult.data || [];
      const transactions = transactionsResult.data || [];

      // Map trades to WalletTransaction format
      const tradeTransactions: WalletTransaction[] = trades.map(trade => ({
        id: trade.id,
        type: 'trade' as const,
        amount: trade.type === 'buy' ? -trade.total_amount : trade.total_amount,
        currency: 'USD',
        status: trade.status === 'completed' ? 'completed' : 'pending',
        description: `${trade.type.toUpperCase()} ${trade.shares} ${trade.symbol} @ $${trade.price}`,
        createdAt: trade.created_at
      }));

      // Map transactions to WalletTransaction format
      const walletTransactions: WalletTransaction[] = transactions.map(tx => ({
        id: tx.id,
        type: tx.transaction_type === 'deposit' ? 'deposit' : 
              tx.transaction_type === 'withdrawal' ? 'withdrawal' : 'fee',
        amount: tx.amount,
        currency: tx.currency || 'USD',
        status: tx.status === 'completed' ? 'completed' : 
                tx.status === 'failed' ? 'failed' : 'pending',
        description: tx.description || `${tx.transaction_type} ${Math.abs(tx.amount)} ${tx.currency}`,
        createdAt: tx.created_at
      }));

      // Combine and sort by date
      const allTransactions = [...tradeTransactions, ...walletTransactions]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);

      return allTransactions;
    } catch (error) {
      devConsole.error("Error fetching transaction history:", error);
      return [];
    }
  }

  static async depositFunds(
    userId: string, 
    amount: number, 
    currency: string = 'USD'
  ): Promise<{ success: boolean; transactionId?: string; error?: string }> {
    try {
      // Ensure wallet exists
      const { error: upsertError } = await supabase
        .from("wallets")
        .upsert({
          user_id: userId,
          currency,
          available_balance: 0
        }, {
          onConflict: 'user_id,currency',
          ignoreDuplicates: true
        });

      if (upsertError) throw upsertError;

      // Get current balance and update
      const { data: currentWallet, error: fetchError } = await supabase
        .from("wallets")
        .select("available_balance")
        .eq("user_id", userId)
        .eq("currency", currency)
        .single();

      if (fetchError) throw fetchError;

      const newBalance = (currentWallet?.available_balance || 0) + amount;

      // Update wallet balance
      const { error: updateError } = await supabase
        .from("wallets")
        .update({
          available_balance: newBalance,
          updated_at: new Date().toISOString()
        })
        .eq("user_id", userId)
        .eq("currency", currency);

      if (updateError) throw updateError;

      // Sync trading account balance
      await this.syncTradingAccountBalance(userId, newBalance);

      // Record transaction
      const { data, error } = await supabase
        .from("transactions")
        .insert({
          user_id: userId,
          transaction_type: 'deposit',
          amount,
          currency,
          status: 'completed',
          description: `Deposit ${amount} ${currency}`
        })
        .select("id")
        .single();

      if (error) throw error;

      return { success: true, transactionId: data.id };
    } catch (error) {
      devConsole.error("Error processing deposit:", error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Deposit failed' 
      };
    }
  }

  static async withdrawFunds(
    userId: string, 
    amount: number, 
    currency: string = 'USD'
  ): Promise<{ success: boolean; transactionId?: string; error?: string }> {
    try {
      // Check available balance first
      const { data: currentWallet, error: fetchError } = await supabase
        .from("wallets")
        .select("available_balance")
        .eq("user_id", userId)
        .eq("currency", currency)
        .single();

      if (fetchError) throw fetchError;

      const currentBalance = currentWallet?.available_balance || 0;
      
      if (currentBalance < amount) {
        return { success: false, error: 'Insufficient funds' };
      }

      const newBalance = currentBalance - amount;

      // Update wallet balance
      const { error: updateError } = await supabase
        .from("wallets")
        .update({
          available_balance: newBalance,
          updated_at: new Date().toISOString()
        })
        .eq("user_id", userId)
        .eq("currency", currency);

      if (updateError) throw updateError;

      // Sync trading account balance
      await this.syncTradingAccountBalance(userId, newBalance);

      // Record transaction
      const { data, error } = await supabase
        .from("transactions")
        .insert({
          user_id: userId,
          transaction_type: 'withdrawal',
          amount: -amount,
          currency,
          status: 'pending',
          description: `Withdraw ${amount} ${currency}`
        })
        .select("id")
        .single();

      if (error) throw error;

      return { success: true, transactionId: data.id };
    } catch (error) {
      devConsole.error("Error processing withdrawal:", error);
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Withdrawal failed' 
      };
    }
  }

  private static async syncTradingAccountBalance(userId: string, newBalance: number): Promise<void> {
    try {
      // F-06: sync ONLY the demo row. The most-recent ACTIVE row is the
      // Alpaca-linked live row once linked — stamping wallet figures onto
      // it would overwrite Alpaca's real cash with fiction. Live rows are
      // synced from Alpaca itself (alpaca-broker get_account), never here.
      const { data: demoAccount } = await supabase
        .from("trading_accounts")
        .select("id, balance, available_balance")
        .eq("user_id", userId)
        .eq("is_active", true)
        .eq("account_type", "demo")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (demoAccount) {
        const balanceDiff = newBalance - demoAccount.available_balance;
        await supabase
          .from("trading_accounts")
          .update({
            available_balance: newBalance,
            balance: demoAccount.balance + balanceDiff,
            updated_at: new Date().toISOString()
          })
          .eq("id", demoAccount.id);
      }
    } catch (error) {
      devConsole.error("Error syncing trading account balance:", error);
    }
  }
}