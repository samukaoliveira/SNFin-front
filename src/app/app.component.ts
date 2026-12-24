import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Attachment, AuditItem, BalancePoint, BudgetSummary, Card, Category, Dashboard, Entry, EntryPage, Identity, Invoice, ReportRow, Account } from './models';
import { FinanceApiService } from './finance-api.service';
import { AuthService } from './auth.service';

@Component({
  selector: 'snfin-finance',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.component.html'
})
export class AppComponent implements OnInit {
  readonly tabs = [
    { id: 'home', label: 'Lançamentos', icon: '⌂' },
    { id: 'ledger', label: 'Contas e categorias', icon: '▤' },
    { id: 'cards', label: 'Cartões', icon: '▣' },
    { id: 'reports', label: 'Relatórios', icon: '▥' },
    { id: 'budgets', label: 'Limites', icon: '◎' },
    { id: 'history', label: 'Histórico', icon: '◷' }
  ];

  busy = false;
  error = '';
  notice = '';
  identity: Identity | null = null;
  activeTab = 'home';
  month = this.currentMonth();

  dashboard: Dashboard | null = null;
  cards: Card[] = [];
  accounts: Account[] = [];
  categories: Category[] = [];

  selectedAccountId: number | null | undefined;
  invoiceCardId: number | null = null;
  showFilters = false;
  searchFilters = this.newSearchFilters();
  searchPage: EntryPage | null = null;
  searchPageIndex = 0;
  selectedIds: number[] = [];

  reportFilters = this.newReportFilters();
  reportRows: ReportRow[] = [];
  balancePoints: BalancePoint[] = [];
  hasReport = false;
  invoiceList: Invoice[] = [];

  budgetSummary: BudgetSummary | null = null;
  showPending = false;
  auditRows: AuditItem[] = [];
  auditPage = 0;
  auditCanLoadMore = false;

  private modalKindValue = '';
  modalTitle = '';
  form: any = {};
  currentEntry: Entry | null = null;
  currentCard: Card | null = null;
  currentAccount: Account | null = null;
  currentCategory: Category | null = null;
  currentInvoice: Invoice | null = null;
  attachments: Attachment[] = [];
  selectedFile: File | null = null;

  constructor(
    public readonly api: FinanceApiService,
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly changeDetector: ChangeDetectorRef
  ) {}

  get modalKind(): string {
    return this.modalKindValue;
  }

  set modalKind(value: string) {
    this.modalKindValue = value;
    if (value) this.error = '';
  }

  ngOnInit(): void {
    this.resetPeriodFilters();
    this.identity = this.auth.identity;
    void this.initializeWorkspace();
  }

  get monthTitle(): string {
    const date = new Date(`${this.month}-01T12:00:00`);
    const value = date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    return value.replace(/^\p{L}/u, first => first.toLocaleUpperCase('pt-BR'));
  }

  get maxReportExpense(): number {
    return Math.max(1, ...this.reportRows.map(row => Number(row.expenses) || 0));
  }

  get searchTotalPages(): number {
    return Math.max(1, Math.ceil((this.searchPage?.total || 0) / 50));
  }

  get hasMultipleSpaces(): boolean {
    return (this.identity?.spaces.length || 0) > 1;
  }

  get availableSpaces(): string[] {
    return this.identity?.spaces || [];
  }

  get activeAccounts(): Account[] {
    return this.accounts.filter(account => !account.archived);
  }

  get activeCategories(): Category[] {
    return this.categories.filter(category => !category.archived);
  }

  get activeCards(): Card[] {
    return this.cards.filter(card => !card.archived);
  }

  get monthlyCardInvoices(): Array<{ card: Card; invoice: Invoice | undefined }> {
    return this.cards.map(card => ({
      card,
      invoice: this.dashboard?.invoices.find(invoice => invoice.cardId === card.id)
    }));
  }

  get accountId(): number | null {
    if (this.selectedAccountId !== undefined) return this.selectedAccountId;
    return this.activeAccounts.find(account => account.type === 'CHECKING')?.id ?? null;
  }

  changeAccount(id: number | null): void {
    this.selectedAccountId = id;
    this.selectedIds = [];
    if (this.searchPage) void this.submitSearch();
  }

  get visibleEntries(): Entry[] {
    const accountId = this.accountId;
    const entries = this.searchPage?.items ?? this.dashboard?.entries ?? [];
    return entries.filter(entry => !entry.cardId && (!accountId || entry.accountId === accountId));
  }

  get selectedInvoice(): Invoice | undefined {
    return this.dashboard?.invoices.find(invoice => invoice.cardId === this.invoiceCardId);
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
    this.searchFilters = this.newSearchFilters();
    this.searchPage = null;
    this.searchPageIndex = 0;
    this.selectedIds = [];
  }

  cardDueDate(card: Card): string {
    const [year, month] = this.month.split('-').map(Number);
    const day = Math.min(card.dueDay, new Date(year, month, 0).getDate());
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  cardInvoiceAmount(invoice: Invoice | undefined): string {
    const amount = Number(invoice?.total) || 0;
    if (amount === 0) return this.money(0);
    return amount > 0 ? `− ${this.money(amount)}` : `+ ${this.money(Math.abs(amount))}`;
  }

  async signOut(): Promise<void> {
    await this.execute(async () => {
      await this.auth.logout();
      await this.router.navigateByUrl('/login');
    });
  }

  async changeSpace(): Promise<void> {
    if (this.activeTab === 'invoice') this.activeTab = 'home';
    if (this.showFilters) this.toggleFilters();
    this.selectedAccountId = undefined;
    this.invoiceList = [];
    await this.execute(async () => {
      await this.refreshAll();
      await this.reloadVisibleData();
    });
  }

  async changeMonth(): Promise<void> {
    if (!this.month) {
      this.month = this.dashboard?.month ?? this.currentMonth();
      return;
    }
    this.resetPeriodFilters();
    this.searchPageIndex = 0;
    this.selectedIds = [];
    await this.execute(async () => {
      const dashboard = await this.api.request<Dashboard>(`/dashboard?month=${encodeURIComponent(this.month)}`);
      if (dashboard.month !== this.month) return;
      if (this.searchPage) await this.loadSearch();
      if (dashboard.month === this.month) this.dashboard = dashboard;
      if (this.activeTab === 'budgets') await this.loadBudgets();
    });
  }

  async shiftMonth(offset: number): Promise<void> {
    const [year, month] = this.month.split('-').map(Number);
    const next = new Date(year, month - 1 + offset, 1);
    this.month = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    await this.changeMonth();
  }

  async switchTab(tab: string): Promise<void> {
    this.activeTab = tab;
    this.selectedIds = [];
    if (tab !== 'home' && this.showFilters) this.toggleFilters();
    this.error = '';
    await this.execute(async () => {
      if (tab === 'reports') {
        this.reportFilters = { ...this.newReportFilters(), from: this.monthStart(), to: this.monthEnd() };
      } else if (tab === 'budgets') {
        await this.loadBudgets();
      } else if (tab === 'history') {
        await this.loadHistory(true);
      }
    });
  }

  async refreshAll(): Promise<void> {
    const [cards, accounts, categories, dashboard] = await Promise.all([
      this.api.request<Card[]>('/cards'),
      this.api.request<Account[]>('/accounts'),
      this.api.request<Category[]>('/categories'),
      this.api.request<Dashboard>(`/dashboard?month=${encodeURIComponent(this.month)}`)
    ]);
    this.cards = cards;
    this.accounts = accounts.sort((a, b) => a.id - b.id);
    if (this.selectedAccountId != null && !this.activeAccounts.some(account => account.id === this.selectedAccountId)) {
      this.selectedAccountId = undefined;
    }
    this.categories = categories;
    if (dashboard.month === this.month) this.dashboard = dashboard;
  }

  private async reloadVisibleData(): Promise<void> {
    if (this.searchPage) await this.loadSearch();
    if (this.activeTab === 'budgets') await this.loadBudgets();
    if (this.activeTab === 'history') await this.loadHistory(true);
  }

  private async reloadAfterChange(): Promise<void> {
    this.selectedIds = [];
    await this.refreshAll();
    await this.reloadVisibleData();
  }

  private async execute(work: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.error = '';
    this.notice = '';
    try {
      await work();
    } catch (error) {
      const issue = error as Error & { status?: number };
      this.error = issue.message || 'Ocorreu um erro inesperado.';
      if (issue.status === 401) {
        void this.auth.expireSession();
      }
    } finally {
      this.busy = false;
      this.changeDetector.markForCheck();
    }
  }

  private async initializeWorkspace(): Promise<void> {
    try {
      await this.refreshAll();
    } catch (error) {
      const issue = error as Error & { status?: number };
      this.error = issue.message || 'Não foi possível carregar seus dados.';
      if (issue.status === 401) void this.auth.expireSession();
    } finally {
      this.changeDetector.markForCheck();
    }
  }

  private currentMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }

  private today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  monthStart(month = this.month): string {
    return `${month}-01`;
  }

  monthEnd(month = this.month): string {
    const [year, monthNumber] = month.split('-').map(Number);
    const finalDay = new Date(year, monthNumber, 0).getDate();
    return `${month}-${String(finalDay).padStart(2, '0')}`;
  }

  private resetPeriodFilters(): void {
    if (this.searchFilters) {
      this.searchFilters.from = this.monthStart();
      this.searchFilters.to = this.monthEnd();
    }
    if (this.reportFilters) {
      this.reportFilters.from = this.monthStart();
      this.reportFilters.to = this.monthEnd();
    }
  }

  money(value: number | string | null | undefined): string {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0);
  }

  dateLabel(value: string | null | undefined): string {
    if (!value) return '—';
    const parts = value.slice(0, 10).split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : value;
  }

  accountName(id: number | null | undefined): string {
    return this.accounts.find(account => account.id === id)?.name || 'Sem conta';
  }

  categoryName(id: number | null | undefined): string {
    return this.categories.find(category => category.id === id)?.name || 'Sem categoria';
  }

  categoryColor(id: number | null | undefined): string {
    return this.categories.find(category => category.id === id)?.color || '#b4c3b6';
  }

  cardName(id: number | null | undefined): string {
    return this.cards.find(card => card.id === id)?.description || 'Cartão';
  }

  entryAmount(entry: Entry): string {
    return `${entry.kind === 'DESPESA' ? '−' : '+'} ${this.money(entry.amount)}`;
  }

  repetitionLabel(entry: Entry): string {
    if (entry.repetition === 'FIXO') return 'Fixo';
    if (entry.repetition === 'PARCELADO') return `Parcelado ${entry.sequence}/${entry.count}`;
    return 'Único';
  }

  openEntry(entry?: Entry): void {
    const cardId = entry ? entry.cardId : this.activeTab === 'invoice' ? this.invoiceCardId : null;
    const accountId = this.accountId ?? (this.activeAccounts.length === 1 ? this.activeAccounts[0].id : null);
    this.currentEntry = entry || null;
    this.modalTitle = entry ? 'Editar lançamento' : 'Novo lançamento';
    this.form = {
      description: entry?.description || '',
      amount: entry?.amount ?? '',
      date: entry?.date || this.today(),
      kind: entry?.kind || 'DESPESA',
      accountId: cardId ? '' : String((entry ? entry.accountId : accountId) ?? ''),
      cardId: cardId ? String(cardId) : '',
      categoryId: entry?.categoryId ? String(entry.categoryId) : '',
      notes: entry?.notes || '',
      paid: entry?.paid || false,
      settledOn: entry?.settledOn || '',
      repetition: entry?.repetition || 'UNICO',
      count: entry && entry.count > 1 ? entry.count : 2,
      frequency: entry?.frequency || 'MENSAL',
      scope: 'ATUAL'
    };
    this.modalKind = 'entry';
  }

  selectEntryAccount(value: string | number): void {
    if (value) this.form.cardId = '';
  }

  selectEntryCard(value: string | number): void {
    if (value) {
      this.form.accountId = '';
    } else if (this.accountId || this.activeAccounts.length === 1) {
      this.form.accountId = String(this.accountId ?? this.activeAccounts[0].id);
    }
  }

  openSettlement(entry: Entry): void {
    this.currentEntry = entry;
    this.modalTitle = 'Quando foi pago?';
    this.form = { settlementDateOption: 'custom', settledOn: '' };
    this.modalKind = 'settleEntry';
  }

  async confirmSettlementToday(): Promise<void> {
    this.form.settlementDateOption = 'today';
    this.form.settledOn = this.today();
    await this.saveModal();
  }

  async confirmSettlementDate(): Promise<void> {
    if (!this.form.settledOn) return;
    this.form.settlementDateOption = 'custom';
    await this.saveModal();
  }

  openCard(card?: Card): void {
    this.currentCard = card || null;
    this.modalTitle = card ? 'Editar cartão' : 'Novo cartão';
    this.form = {
      description: card?.description || '',
      creditLimit: card?.creditLimit ?? 0,
      closingDay: card?.closingDay ?? 10,
      dueDay: card?.dueDay ?? 20,
      paymentAccountId: card?.paymentAccountId ? String(card.paymentAccountId) : '',
      archived: card?.archived || false
    };
    this.modalKind = 'card';
  }

  openAccount(account?: Account): void {
    this.currentAccount = account || null;
    this.modalTitle = account ? 'Editar conta' : 'Nova conta';
    this.form = {
      name: account?.name || '',
      type: account?.type || 'CHECKING',
      initialBalance: account?.initialBalance ?? 0,
      includeInTotal: account?.includeInTotal ?? true,
      archived: account?.archived || false
    };
    this.modalKind = 'account';
  }

  openAdjustment(account: Account): void {
    this.currentAccount = account;
    this.modalTitle = 'Ajustar saldo';
    this.form = { balance: account.balance, date: this.today() };
    this.modalKind = 'adjust';
  }

  openCategory(category?: Category): void {
    this.currentCategory = category || null;
    this.modalTitle = category ? 'Editar categoria' : 'Nova categoria';
    this.form = {
      name: category?.name || '',
      color: category?.color || '#43a047',
      parentId: category?.parentId ? String(category.parentId) : '',
      archived: category?.archived || false
    };
    this.modalKind = 'category';
  }

  openCategoryDelete(category: Category): void {
    if (!category.archived) {
      this.error = 'Arquive a categoria antes de excluí-la.';
      return;
    }
    this.currentCategory = category;
    this.modalTitle = 'Excluir categoria';
    this.form = { replacementId: '' };
    this.modalKind = 'categoryDelete';
  }

  openTransfer(): void {
    this.currentEntry = null;
    this.modalTitle = 'Nova transferência';
    this.form = {
      fromAccountId: '', toAccountId: '', description: 'Transferência', amount: '',
      date: this.today(), repetition: 'UNICO', count: 2, frequency: 'MENSAL',
      paid: false, settledOn: ''
    };
    this.modalKind = 'transfer';
  }

  openTransferActions(entry: Entry): void {
    this.currentEntry = entry;
    this.modalTitle = 'Transferência';
    this.form = { scope: 'ATUAL', operation: 'settle', paid: !entry.paid, date: this.today() };
    this.modalKind = 'transferAction';
  }

  openDeleteEntry(entry: Entry): void {
    this.currentEntry = entry;
    this.modalTitle = 'Excluir lançamento';
    this.form = { scope: 'ATUAL' };
    this.modalKind = 'deleteEntry';
  }

  openMoveEntry(entry: Entry): void {
    this.currentEntry = entry;
    this.modalTitle = 'Mover para outra fatura';
    this.form = { offset: 1 };
    this.modalKind = 'moveEntry';
  }

  async openInvoice(cardId: number, month = this.month): Promise<void> {
    if (month !== this.month) {
      this.month = month;
      await this.changeMonth();
      if (this.error) return;
    }
    this.invoiceCardId = cardId;
    await this.switchTab('invoice');
  }

  async openPayment(invoice: Invoice): Promise<void> {
    await this.execute(async () => {
      this.currentInvoice = await this.api.request<Invoice>(`/invoices/${invoice.id}`);
      const account = this.cards.find(card => card.id === invoice.cardId)?.paymentAccountId;
      this.modalTitle = 'Pagar fatura';
      this.form = {
        amount: this.currentInvoice.outstanding,
        date: this.today(),
        accountId: account ? String(account) : ''
      };
      this.modalKind = 'payment';
    });
  }

  openCarry(invoice: Invoice): void {
    this.currentInvoice = invoice;
    this.modalTitle = 'Transferir saldo da fatura';
    this.form = { interest: 0 };
    this.modalKind = 'carry';
  }

  async undoCarry(invoice: Invoice): Promise<void> {
    if (!invoice.outgoingCarryId) return;
    await this.execute(async () => {
      await this.api.request<void>(`/carries/${invoice.outgoingCarryId}`, 'DELETE');
      await this.reloadAfterChange();
      this.notice = 'Transferência de saldo revertida.';
    });
  }

  async duplicateEntry(entry: Entry): Promise<void> {
    await this.execute(async () => {
      await this.api.request(`/entries/${entry.id}/duplicate`, 'POST');
      await this.reloadAfterChange();
      this.notice = 'Lançamento duplicado.';
    });
  }

  async deletePayment(paymentId: number): Promise<void> {
    if (!window.confirm('Excluir este pagamento da fatura?')) return;
    await this.execute(async () => {
      await this.api.request<void>(`/payments/${paymentId}`, 'DELETE');
      this.closeModal();
      this.notice = 'Pagamento excluído.';
      await this.refreshAll();
    });
  }

  async showAttachments(entry: Entry): Promise<void> {
    await this.execute(async () => {
      this.currentEntry = entry;
      this.attachments = await this.api.request<Attachment[]>(`/entries/${entry.id}/attachments`);
      this.selectedFile = null;
      this.modalTitle = 'Comprovantes';
      this.modalKind = 'attachments';
    });
  }

  selectFile(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFile = input.files?.[0] || null;
  }

  async uploadAttachment(): Promise<void> {
    if (!this.currentEntry || !this.selectedFile) {
      this.error = 'Escolha um arquivo para enviar.';
      return;
    }
    if (this.selectedFile.size > 5 * 1024 * 1024) {
      this.error = 'O arquivo deve ter até 5 MB.';
      return;
    }
    await this.execute(async () => {
      const data = new FormData();
      data.append('file', this.selectedFile as File);
      await this.api.request(`/entries/${this.currentEntry?.id}/attachments`, 'POST', data);
      this.closeModal();
      this.notice = 'Comprovante enviado.';
    });
  }

  async downloadAttachment(attachment: Attachment): Promise<void> {
    await this.execute(async () => {
      const blob = await this.api.download(attachment.id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = attachment.filename || 'comprovante';
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  async removeAttachment(attachment: Attachment): Promise<void> {
    await this.execute(async () => {
      await this.api.request<void>(`/attachments/${attachment.id}`, 'DELETE');
      this.closeModal();
      this.notice = 'Comprovante excluído.';
    });
  }

  openBudget(categoryId?: number): void {
    this.modalTitle = categoryId ? 'Editar limite' : 'Definir limite';
    this.form = { categoryId: categoryId ? String(categoryId) : '', amount: '' };
    const existing = this.budgetSummary?.budgets.find(item => item.categoryId === categoryId);
    if (existing) this.form.amount = existing.limit;
    this.modalKind = 'budget';
  }

  openClearMovements(): void {
    this.modalTitle = 'Excluir movimentações';
    this.form = { confirmation: '' };
    this.modalKind = 'clearMovements';
  }

  closeModal(): void {
    this.modalKind = '';
    this.currentEntry = null;
    this.currentCard = null;
    this.currentAccount = null;
    this.currentCategory = null;
    this.currentInvoice = null;
    this.selectedFile = null;
    this.error = '';
  }

  async saveModal(): Promise<void> {
    await this.execute(async () => {
      const f = this.form;
      switch (this.modalKind) {
        case 'entry':
          await this.saveEntry(f);
          break;
        case 'card':
          await this.api.request(`/cards${this.currentCard ? `/${this.currentCard.id}` : ''}`, this.currentCard ? 'PUT' : 'POST', {
            description: f.description, creditLimit: Number(f.creditLimit), closingDay: Number(f.closingDay),
            dueDay: Number(f.dueDay), archived: Boolean(f.archived), paymentAccountId: this.asNumber(f.paymentAccountId)
          });
          break;
        case 'account':
          await this.api.request(`/accounts${this.currentAccount ? `/${this.currentAccount.id}` : ''}`, this.currentAccount ? 'PUT' : 'POST', {
            name: f.name, type: f.type, initialBalance: Number(f.initialBalance),
            includeInTotal: Boolean(f.includeInTotal), archived: Boolean(f.archived)
          });
          break;
        case 'adjust':
          await this.api.request(`/accounts/${this.currentAccount?.id}/adjust`, 'POST', { balance: Number(f.balance), date: f.date });
          break;
        case 'category':
          await this.api.request(`/categories${this.currentCategory ? `/${this.currentCategory.id}` : ''}`, this.currentCategory ? 'PUT' : 'POST', {
            name: f.name, color: f.color, parentId: this.asNumber(f.parentId), archived: Boolean(f.archived)
          });
          break;
        case 'categoryDelete':
          if (!f.replacementId) throw new Error('Selecione uma categoria substituta.');
          await this.api.request(`/categories/${this.currentCategory?.id}?replacementId=${f.replacementId}`, 'DELETE');
          break;
        case 'transfer':
          if (!f.fromAccountId || !f.toAccountId) throw new Error('Selecione as contas de origem e destino.');
          if (f.fromAccountId === f.toAccountId) throw new Error('A origem e o destino precisam ser diferentes.');
          await this.api.request('/transfers', 'POST', {
            fromAccountId: Number(f.fromAccountId), toAccountId: Number(f.toAccountId),
            description: f.description, date: f.date, amount: Number(f.amount), paid: Boolean(f.paid),
            settledOn: f.settledOn || null, repetition: f.repetition, count: Number(f.count), frequency: f.frequency
          });
          break;
        case 'transferAction':
          if (!this.currentEntry) break;
          if (f.operation === 'delete') {
            await this.api.request(`/transfers/${this.currentEntry.id}?scope=${f.scope}`, 'DELETE');
          } else {
            await this.api.request(`/transfers/${this.currentEntry.id}/settlement`, 'PUT', { paid: Boolean(f.paid), date: f.date });
          }
          break;
        case 'settleEntry':
          if (!this.currentEntry) break;
          {
            const settledOn = f.settlementDateOption === 'today' ? this.today() : f.settledOn;
            if (!settledOn) throw new Error('Informe a data do pagamento.');
            if (this.currentEntry.transferId) {
              await this.api.request(`/transfers/${this.currentEntry.id}/settlement`, 'PUT', { paid: true, date: settledOn });
            } else {
              await this.api.request(`/entries/${this.currentEntry.id}?scope=ATUAL`, 'PUT', {
                description: this.currentEntry.description,
                date: this.currentEntry.date,
                amount: this.currentEntry.amount,
                kind: this.currentEntry.kind,
                paid: true,
                settledOn,
                accountId: this.currentEntry.accountId,
                categoryId: this.currentEntry.categoryId,
                notes: this.currentEntry.notes
              });
            }
          }
          break;
        case 'deleteEntry':
          if (this.currentEntry) await this.api.request(`/entries/${this.currentEntry.id}?scope=${f.scope}`, 'DELETE');
          break;
        case 'moveEntry':
          if (this.currentEntry) await this.api.request(`/entries/${this.currentEntry.id}/move?offset=${Number(f.offset)}`, 'POST');
          break;
        case 'payment':
          if (!this.currentInvoice) break;
          await this.api.request(`/invoices/${this.currentInvoice.id}/payments`, 'POST', {
            amount: Number(f.amount), date: f.date, accountId: this.asNumber(f.accountId)
          });
          break;
        case 'carry':
          if (!this.currentInvoice) break;
          await this.api.request(`/invoices/${this.currentInvoice.id}/carry`, 'POST', { interest: Number(f.interest) });
          break;
        case 'budget':
          if (!f.categoryId) throw new Error('Selecione uma categoria.');
          await this.api.request(`/budgets/${this.month}/${f.categoryId}`, 'PUT', { amount: Number(f.amount) });
          break;
        case 'clearMovements':
          await this.api.request('/movements/clear', 'POST', { confirmation: f.confirmation });
          break;
      }
      this.closeModal();
      this.notice = 'Alterações salvas.';
      await this.reloadAfterChange();
    });
  }

  private async saveEntry(f: any): Promise<void> {
    const accountId = this.asNumber(f.accountId);
    const cardId = this.asNumber(f.cardId);
    if (!this.currentEntry && accountId && cardId) throw new Error('Selecione uma conta ou um cartão para o lançamento.');
    if (!cardId && !accountId && !this.currentEntry) throw new Error('Selecione uma conta ou um cartão.');
    const entry = {
      description: f.description,
      date: f.date,
      amount: Number(f.amount),
      kind: f.kind,
      paid: Boolean(f.paid),
      settledOn: f.settledOn || null,
      accountId: this.currentEntry?.cardId ? null : accountId,
      categoryId: this.asNumber(f.categoryId),
      notes: f.notes || null
    };
    if (this.currentEntry) {
      await this.api.request(`/entries/${this.currentEntry.id}?scope=${f.scope || 'ATUAL'}`, 'PUT', entry);
    } else {
      await this.api.request('/entries', 'POST', {
        ...entry,
        cardId,
        repetition: f.repetition,
        count: Number(f.count),
        frequency: f.frequency
      });
    }
  }

  private asNumber(value: unknown): number | null {
    if (value === '' || value === null || value === undefined) return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  async deleteCard(card: Card): Promise<void> {
    if (!window.confirm(`Excluir o cartão “${card.description}”?`)) return;
    await this.execute(async () => {
      await this.api.request<void>(`/cards/${card.id}`, 'DELETE');
      await this.reloadAfterChange();
      this.notice = 'Cartão excluído.';
    });
  }

  async moveInvoiceEntryVisibility(entry: Entry): Promise<void> {
    await this.execute(async () => {
      await this.api.request(`/entries/${entry.id}/visibility`, 'PUT', { hidden: !entry.hiddenFromInvoice });
      this.closeModal();
      this.notice = 'Visibilidade da compra atualizada.';
      await this.refreshAll();
    });
  }

  private newSearchFilters(): any {
    return { from: this.monthStart(), to: this.monthEnd(), query: '', kind: '', paid: '', categoryId: '' };
  }

  private newReportFilters(): any {
    return { from: this.monthStart(), to: this.monthEnd(), grouping: 'MES', invoiceDate: 'false', categoryId: '', accountId: '', cardId: '', paid: '' };
  }

  async loadSearch(): Promise<void> {
    const params = new URLSearchParams({ excludeCards: 'true' });
    if (this.accountId) params.set('accountId', String(this.accountId));
    for (const key of ['from', 'to', 'query', 'kind', 'paid', 'categoryId']) {
      const value = this.searchFilters[key];
      if (value !== '' && value !== null && value !== undefined) params.set(key, String(value));
    }
    params.set('page', String(this.searchPageIndex));
    params.set('size', '50');
    const filters = this.searchFilters;
    const account = this.accountId;
    const month = this.month;
    const result = await this.api.request<EntryPage>(`/entries?${params.toString()}`);
    if (filters !== this.searchFilters || account !== this.accountId || month !== this.month) return;
    this.searchPage = result;
    this.selectedIds = [];
  }

  async submitSearch(): Promise<void> {
    this.searchPageIndex = 0;
    await this.execute(async () => this.loadSearch());
  }

  async changeSearchPage(offset: number): Promise<void> {
    this.searchPageIndex = Math.max(0, this.searchPageIndex + offset);
    await this.execute(async () => this.loadSearch());
  }

  toggleSelected(id: number, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.selectedIds = checked
      ? [...new Set([...this.selectedIds, id])]
      : this.selectedIds.filter(selected => selected !== id);
  }

  async bulkEntries(remove: boolean): Promise<void> {
    if (!this.selectedIds.length) {
      this.error = 'Selecione pelo menos um lançamento.';
      return;
    }
    const question = remove ? 'Excluir os lançamentos selecionados?' : 'Liquidar os lançamentos selecionados?';
    if (!window.confirm(question)) return;
    await this.execute(async () => {
      await this.api.request<void>('/entries/bulk', 'POST', {
        ids: this.selectedIds, delete: remove, paid: remove ? null : true, settledOn: this.today()
      });
      await this.reloadAfterChange();
      this.notice = remove ? 'Lançamentos excluídos.' : 'Lançamentos liquidados.';
    });
  }

  async generateReport(): Promise<void> {
    await this.execute(async () => {
      const filters = this.reportFilters;
      const query = new URLSearchParams({
        from: filters.from, to: filters.to, grouping: filters.grouping, invoiceDate: filters.invoiceDate
      });
      for (const key of ['categoryId', 'accountId', 'cardId', 'paid']) {
        if (filters[key] !== '') query.set(key, String(filters[key]));
      }
      const balancesQuery = new URLSearchParams({ from: filters.from, to: filters.to, grouping: filters.grouping });
      if (filters.accountId) balancesQuery.set('accountId', filters.accountId);
      const [rows, points] = await Promise.all([
        this.api.request<ReportRow[]>(`/reports/categories?${query.toString()}`),
        this.api.request<BalancePoint[]>(`/balances?${balancesQuery.toString()}`)
      ]);
      this.reportRows = rows;
      this.balancePoints = points;
      this.hasReport = true;
    });
  }

  async loadInvoiceList(): Promise<void> {
    await this.execute(async () => {
      const year = this.month.slice(0, 4);
      this.invoiceList = await this.api.request<Invoice[]>(`/invoices?from=${year}-01&to=${year}-12`);
    });
  }

  async loadBudgets(): Promise<void> {
    this.budgetSummary = await this.api.request<BudgetSummary>(`/budgets/${this.month}`);
  }

  async copyBudgets(): Promise<void> {
    const [year, month] = this.month.split('-').map(Number);
    const previous = new Date(year, month - 2, 1);
    const from = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
    await this.execute(async () => {
      this.budgetSummary = await this.api.request<BudgetSummary>(`/budgets/copy?from=${from}&to=${this.month}`, 'POST');
      this.notice = 'Limites copiados do mês anterior.';
    });
  }

  async deleteBudget(categoryId: number): Promise<void> {
    await this.execute(async () => {
      await this.api.request<void>(`/budgets/${this.month}/${categoryId}`, 'DELETE');
      await this.loadBudgets();
      this.notice = 'Limite removido.';
    });
  }

  async loadHistory(reset = false): Promise<void> {
    if (reset) {
      this.auditPage = 0;
      this.auditRows = [];
    }
    const rows = await this.api.request<AuditItem[]>(`/audit?page=${this.auditPage}&size=50`);
    this.auditRows = [...this.auditRows, ...rows];
    this.auditCanLoadMore = rows.length === 50;
  }

  async loadMoreHistory(): Promise<void> {
    this.auditPage += 1;
    await this.execute(async () => this.loadHistory());
  }

  progressPercent(used: number, limit: number): number {
    if (limit <= 0) return 0;
    return Math.min(100, Math.max(0, (used / limit) * 100));
  }

  budgetUsed(budget: { paid: number; pending: number }): number {
    return Number(budget.paid) + (this.showPending ? Number(budget.pending) : 0);
  }

  parentCategories(category?: Category): Category[] {
    return this.activeCategories.filter(item => !item.parentId && item.id !== category?.id);
  }

  accountType(type: string): string {
    return ({ CHECKING: 'Conta corrente', SAVINGS: 'Poupança', OTHER: 'Outra', CREDIT_CARD: 'Cartão de crédito' } as Record<string, string>)[type] || type;
  }

  invoiceStatus(status: string): string {
    return ({
      ABERTA: 'Em aberto', PARCIAL: 'Parcialmente paga', PAGA: 'Paga', TRANSFERIDA: 'Saldo transferido',
      OPEN: 'Em aberto', PARTIAL: 'Parcialmente paga', PAID: 'Paga', CARRIED: 'Saldo transferido'
    } as Record<string, string>)[status] || status;
  }
}
