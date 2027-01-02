import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  FlatList,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { SafeAreaView, SafeAreaProvider } from 'react-native-safe-area-context';
import { useState, useMemo } from 'react';
import {
  Bell,
  BellOff,
  ChevronLeft,
  TrendingUp,
  TrendingDown,
  Pencil,
  Trash2,
  Banknote,
  Plus,
} from 'lucide-react-native';
import {
  useHoldings,
  usePortfolioSummary,
  useCreateHolding,
  useUpdateHolding,
  useDeleteHolding,
  useHoldingIncomeHistory,
  useAddDividend,
  type HoldingWithValue,
  type AssetType,
  type CreateHoldingDTO,
  type IncomeType,
} from '@/api/holdings';
import {
  usePriceAlerts,
  useCreatePriceAlert,
  useDeletePriceAlert,
  useTogglePriceAlert,
  type PriceAlert,
} from '@/api/priceAlerts';
import { useAccounts } from '@/api/transactions';
import { formatCurrency, formatPercentage } from '@/lib/formatters';
import { Skeleton } from '@/components/Skeleton';
import { radius, spacing, type ThemeColors, getShadow } from '@/theme';
import { useTheme } from '@/theme/useTheme';

type TabFilter = 'all' | 'crypto' | 'stock' | 'etf' | 'bond';

const ASSET_COLORS: Record<string, string> = {
  crypto: '#F59E0B',
  stock: '#3B82F6',
  etf: '#8B5CF6',
  bond: '#10B981',
};

export default function PortfolioScreen() {
  const [activeTab, setActiveTab] = useState<TabFilter>('all');
  const [formModalVisible, setFormModalVisible] = useState(false);
  const [editingHolding, setEditingHolding] = useState<HoldingWithValue | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showAccountPicker, setShowAccountPicker] = useState(false);
  const [formData, setFormData] = useState({
    assetType: 'crypto' as AssetType,
    accountId: '',
    symbol: '',
    quantity: '',
    averageBuyPrice: '',
    currency: 'EUR',
  });

  const [alertsHolding, setAlertsHolding] = useState<HoldingWithValue | null>(null);
  const [alertView, setAlertView] = useState<'list' | 'form'>('list');
  const [alertForm, setAlertForm] = useState({
    condition: 'above' as 'above' | 'below',
    price: '',
  });

  const [incomeModalHolding, setIncomeModalHolding] = useState<HoldingWithValue | null>(null);
  const [incomeView, setIncomeView] = useState<'history' | 'form'>('history');
  const [incomeForm, setIncomeForm] = useState({
    type: 'dividend' as IncomeType,
    amount: '',
    currency: 'EUR',
    date: new Date().toISOString().split('T')[0]!,
    notes: '',
  });

  const { colors, shadow, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, shadow), [isDark]);

  const { data: holdings = [], isLoading, refetch } = useHoldings();
  const { data: summary, isLoading: summaryLoading } = usePortfolioSummary();
  const { data: accounts = [] } = useAccounts();

  const { mutate: createHolding, isPending: createPending } = useCreateHolding();
  const { mutate: updateHolding, isPending: updatePending } = useUpdateHolding();
  const { mutate: deleteHolding, isPending: deletePending } = useDeleteHolding();

  const { data: incomeHistory, isLoading: incomeLoading } = useHoldingIncomeHistory(
    incomeModalHolding?._id ?? null,
  );
  const { mutate: addDividend, isPending: addPending } = useAddDividend();

  const { data: priceAlerts = [], isLoading: alertsLoading } = usePriceAlerts(
    alertsHolding?._id ?? '',
  );
  const { mutate: createPriceAlert, isPending: createAlertPending } = useCreatePriceAlert();
  const { mutate: deletePriceAlert } = useDeletePriceAlert();
  const { mutate: togglePriceAlert } = useTogglePriceAlert();

  const handleRefresh = async () => {
    setRefreshing(true);
    await refetch();
    setRefreshing(false);
  };

  const filteredHoldings = holdings.filter((h) => activeTab === 'all' || h.assetType === activeTab);

  const holdingCounts = {
    all: holdings.length,
    crypto: holdings.filter((h) => h.assetType === 'crypto').length,
    stock: holdings.filter((h) => h.assetType === 'stock').length,
    etf: holdings.filter((h) => h.assetType === 'etf').length,
    bond: holdings.filter((h) => h.assetType === 'bond').length,
  };

  const handleOpenModal = (holding?: HoldingWithValue) => {
    if (holding) {
      setEditingHolding(holding);
      setFormData({
        assetType: holding.assetType,
        accountId: holding.accountId,
        symbol: holding.symbol,
        quantity: holding.quantity,
        averageBuyPrice: String(holding.averageBuyPrice / 100),
        currency: holding.currency,
      });
    } else {
      setEditingHolding(null);
      setFormData({
        assetType: 'crypto',
        accountId: accounts[0]?._id || '',
        symbol: '',
        quantity: '',
        averageBuyPrice: '',
        currency: 'EUR',
      });
    }
    setFormModalVisible(true);
  };

  const handleCloseModal = () => {
    setFormModalVisible(false);
    setEditingHolding(null);
    setShowAccountPicker(false);
  };

  const handleSubmit = () => {
    if (
      !formData.symbol ||
      !formData.quantity ||
      !formData.averageBuyPrice ||
      !formData.accountId
    ) {
      Alert.alert('Error', 'Por favor completa todos los campos obligatorios');
      return;
    }

    const holdingData: CreateHoldingDTO = {
      accountId: formData.accountId,
      assetType: formData.assetType,
      symbol: formData.symbol.toUpperCase(),
      quantity: formData.quantity,
      averageBuyPrice: Math.round(parseFloat(formData.averageBuyPrice) * 100),
      currency: formData.currency,
    };

    if (editingHolding) {
      updateHolding(
        {
          id: editingHolding._id,
          data: {
            accountId: formData.accountId,
            quantity: formData.quantity,
            averageBuyPrice: Math.round(parseFloat(formData.averageBuyPrice) * 100),
            currency: formData.currency,
          },
        },
        {
          onSuccess: () => {
            handleCloseModal();
            refetch();
          },
          onError: () => Alert.alert('Error', 'No se pudo actualizar la posición'),
        },
      );
    } else {
      createHolding(holdingData, {
        onSuccess: () => {
          handleCloseModal();
          refetch();
        },
        onError: () => Alert.alert('Error', 'No se pudo crear la posición'),
      });
    }
  };

  const handleDelete = (holding: HoldingWithValue) => {
    Alert.alert(
      'Eliminar posición',
      `¿Seguro que deseas eliminar ${holding.name ?? holding.symbol}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: () =>
            deleteHolding(holding._id, {
              onSuccess: () => refetch(),
              onError: () => Alert.alert('Error', 'No se pudo eliminar'),
            }),
        },
      ],
    );
  };

  const handleOpenIncomeModal = (holding: HoldingWithValue) => {
    setIncomeModalHolding(holding);
    setIncomeView('history');
    setIncomeForm({
      type: 'dividend',
      amount: '',
      currency: holding.currency,
      date: new Date().toISOString().split('T')[0]!,
      notes: '',
    });
  };

  const handleCloseIncomeModal = () => {
    setIncomeModalHolding(null);
  };

  const handleOpenAlertsModal = (holding: HoldingWithValue) => {
    setAlertsHolding(holding);
    setAlertView('list');
    setAlertForm({ condition: 'above', price: '' });
  };

  const handleCloseAlertsModal = () => {
    setAlertsHolding(null);
  };

  const handleAlertSubmit = () => {
    if (!alertsHolding || !alertForm.price) return;
    const parsed = parseFloat(alertForm.price);
    if (isNaN(parsed) || parsed <= 0) {
      Alert.alert('Error', 'Introduce un precio válido');
      return;
    }
    createPriceAlert(
      {
        holdingId: alertsHolding._id,
        condition: alertForm.condition,
        targetPrice: Math.round(parsed * 100),
      },
      {
        onSuccess: () => {
          setAlertView('list');
          setAlertForm({ condition: 'above', price: '' });
        },
        onError: () => Alert.alert('Error', 'No se pudo crear la alerta'),
      },
    );
  };

  const handleIncomeSubmit = () => {
    if (!incomeModalHolding || !incomeForm.amount) return;
    const parsed = parseFloat(incomeForm.amount);
    if (isNaN(parsed) || parsed <= 0) {
      Alert.alert('Error', 'Introduce un importe válido');
      return;
    }
    addDividend(
      {
        holdingId: incomeModalHolding._id,
        data: {
          type: incomeForm.type,
          amount: Math.round(parsed * 100),
          currency: incomeForm.currency,
          date: incomeForm.date,
          notes: incomeForm.notes || undefined,
        },
      },
      {
        onSuccess: () => {
          setIncomeView('history');
          setIncomeForm((prev) => ({ ...prev, amount: '', notes: '' }));
        },
        onError: () => Alert.alert('Error', 'No se pudo registrar el ingreso'),
      },
    );
  };

  const isFormValid = !!(
    formData.symbol &&
    formData.quantity &&
    formData.averageBuyPrice &&
    formData.accountId
  );
  const isPending = createPending || updatePending || deletePending;
  const selectedAccount = accounts.find((acc) => acc._id === formData.accountId);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Cartera</Text>
            <Text style={styles.subtitle}>
              {holdings.length} posición{holdings.length !== 1 ? 'es' : ''}
            </Text>
          </View>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => handleOpenModal()}
            disabled={isPending}
            activeOpacity={0.85}
          >
            <Text style={styles.addButtonText}>+ Nueva</Text>
          </TouchableOpacity>
        </View>

        {/* Summary Card */}
        {summary && holdings.length > 0 && (
          <View style={styles.summaryCard}>
            {summaryLoading ? (
              <Skeleton height={120} style={{ borderRadius: radius.xl }} />
            ) : (
              <>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Valor total</Text>
                  <Text style={styles.summaryTotal}>{formatCurrency(summary.totalValue)}</Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>P&L</Text>
                  <View style={styles.pnlContainer}>
                    {summary.totalPnl >= 0 ? (
                      <TrendingUp size={14} color={colors.income} />
                    ) : (
                      <TrendingDown size={14} color={colors.expense} />
                    )}
                    <Text
                      style={[
                        styles.pnlValue,
                        { color: summary.totalPnl >= 0 ? colors.income : colors.expense },
                      ]}
                    >
                      {formatCurrency(summary.totalPnl)} (
                      {formatPercentage(summary.totalPnlPercentage)})
                    </Text>
                  </View>
                </View>
                {(summary.totalDividendsYtd ?? 0) > 0 && (
                  <>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Dividendos YTD</Text>
                      <Text style={[styles.pnlValue, { color: '#D97706' }]}>
                        +{formatCurrency(summary.totalDividendsYtd)}
                      </Text>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryRow}>
                      <Text style={styles.summaryLabel}>Rendimiento total</Text>
                      <Text style={[styles.pnlValue, { color: colors.income }]}>
                        +{formatCurrency(summary.totalPnl + summary.totalDividendsYtd)}
                      </Text>
                    </View>
                  </>
                )}
                {summary.byAssetType.length > 0 && (
                  <>
                    <View style={styles.summaryDivider} />
                    <Text style={[styles.summaryLabel, { marginBottom: spacing.sm }]}>
                      Distribución
                    </Text>
                    <View style={styles.distributionRow}>
                      {summary.byAssetType.map((item) => (
                        <View
                          key={item.type}
                          style={[
                            styles.distBadge,
                            { backgroundColor: (ASSET_COLORS[item.type] || colors.primary) + '18' },
                          ]}
                        >
                          <Text
                            style={[
                              styles.distBadgeText,
                              { color: ASSET_COLORS[item.type] || colors.primary },
                            ]}
                          >
                            {item.type.charAt(0).toUpperCase() + item.type.slice(1)}{' '}
                            {formatPercentage(item.percentage)}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </>
                )}
              </>
            )}
          </View>
        )}

        {/* Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {(['all', 'crypto', 'stock', 'etf', 'bond'] as const).map((tab) => (
            <TouchableOpacity
              key={tab}
              style={[styles.tab, activeTab === tab && styles.tabActive]}
              onPress={() => setActiveTab(tab)}
              activeOpacity={0.7}
            >
              <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)} ({holdingCounts[tab]})
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Holdings */}
        {isLoading ? (
          <View style={{ padding: spacing.xl }}>
            <Skeleton height={88} style={{ marginBottom: spacing.md, borderRadius: radius.xl }} />
            <Skeleton height={88} style={{ marginBottom: spacing.md, borderRadius: radius.xl }} />
          </View>
        ) : filteredHoldings.length > 0 ? (
          <FlatList
            data={filteredHoldings}
            keyExtractor={(item) => item._id}
            scrollEnabled={false}
            contentContainerStyle={styles.holdingsList}
            renderItem={({ item }) => (
              <View style={styles.holdingCard}>
                <View style={styles.holdingTop}>
                  <View
                    style={[
                      styles.holdingTypeDot,
                      { backgroundColor: ASSET_COLORS[item.assetType] || colors.primary },
                    ]}
                  />
                  <View style={styles.holdingInfo}>
                    <Text style={styles.holdingSymbol}>{item.name ?? item.symbol}</Text>
                    <Text style={styles.holdingDetails}>
                      {item.quantity} @ {formatCurrency(item.averageBuyPrice)}
                    </Text>
                  </View>
                  <View style={styles.holdingRight}>
                    <Text style={styles.holdingValue}>{formatCurrency(item.currentValue)}</Text>
                    <Text
                      style={[
                        styles.holdingPnl,
                        { color: item.pnl >= 0 ? colors.income : colors.expense },
                      ]}
                    >
                      {item.pnl >= 0 ? '+' : ''}
                      {formatCurrency(item.pnl)} ({formatPercentage(item.pnlPercentage)})
                    </Text>
                  </View>
                </View>
                <View style={styles.holdingBottom}>
                  <Text style={styles.portfolioPct}>
                    {formatPercentage(item.portfolioPercentage)} de cartera
                  </Text>
                  <View style={styles.holdingActions}>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.primaryLight }]}
                      onPress={() => handleOpenAlertsModal(item)}
                      disabled={isPending}
                    >
                      <Bell size={14} color={colors.primary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: '#D9770618' }]}
                      onPress={() => handleOpenIncomeModal(item)}
                      disabled={isPending}
                    >
                      <Banknote size={14} color="#D97706" />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => handleOpenModal(item)}
                      disabled={isPending}
                    >
                      <Pencil size={14} color={colors.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: colors.expenseLight }]}
                      onPress={() => handleDelete(item)}
                      disabled={isPending}
                    >
                      <Trash2 size={14} color={colors.expense} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )}
          />
        ) : (
          <View style={styles.emptyState}>
            <Text style={styles.emptyTitle}>Sin posiciones</Text>
            <Text style={styles.emptyText}>
              {holdings.length === 0
                ? 'Crea tu primera posición para comenzar'
                : 'No hay posiciones en esta categoría'}
            </Text>
            {holdings.length === 0 && (
              <TouchableOpacity
                style={styles.emptyCTA}
                onPress={() => handleOpenModal()}
                disabled={isPending}
              >
                <Text style={styles.emptyCTAText}>Crear posición</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Income Modal */}
      <Modal
        visible={incomeModalHolding !== null}
        animationType="slide"
        onRequestClose={handleCloseIncomeModal}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalContainer} edges={['top', 'left', 'right', 'bottom']}>
            <View style={styles.modalNav}>
              <TouchableOpacity
                onPress={
                  incomeView === 'form' ? () => setIncomeView('history') : handleCloseIncomeModal
                }
                style={styles.backButton}
              >
                <ChevronLeft size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.modalNavTitle}>
                {incomeModalHolding?.name ?? incomeModalHolding?.symbol} —{' '}
                {incomeView === 'form' ? 'Registrar ingreso' : 'Dividendos'}
              </Text>
              <View style={{ width: 36 }} />
            </View>

            {incomeView === 'history' ? (
              <>
                {/* YTD summary + add button */}
                <View style={styles.incomeHeaderRow}>
                  {incomeHistory && incomeHistory.totalYtd > 0 ? (
                    <View style={styles.incomeYtdBadge}>
                      <Text style={styles.incomeYtdText}>
                        YTD +{formatCurrency(incomeHistory.totalYtd)}
                      </Text>
                    </View>
                  ) : (
                    <View />
                  )}
                  <TouchableOpacity
                    style={styles.addIncomeBtn}
                    onPress={() => setIncomeView('form')}
                  >
                    <Plus size={14} color={colors.white} />
                    <Text style={styles.addIncomeBtnText}>Añadir</Text>
                  </TouchableOpacity>
                </View>

                {incomeLoading ? (
                  <View style={{ padding: spacing.xl }}>
                    <Skeleton height={64} borderRadius={radius.xl} marginBottom={spacing.md} />
                    <Skeleton height={64} borderRadius={radius.xl} />
                  </View>
                ) : incomeHistory && incomeHistory.records.length > 0 ? (
                  <FlatList
                    data={incomeHistory.records}
                    keyExtractor={(item) => item._id}
                    contentContainerStyle={{
                      paddingHorizontal: spacing.xl,
                      paddingTop: spacing.sm,
                    }}
                    renderItem={({ item }) => (
                      <View style={styles.incomeItem}>
                        <View style={styles.incomeItemLeft}>
                          <View
                            style={[
                              styles.incomeTypeBadge,
                              {
                                backgroundColor:
                                  item.type === 'dividend' ? '#D9770618' : '#8B5CF618',
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.incomeTypeBadgeText,
                                { color: item.type === 'dividend' ? '#D97706' : '#8B5CF6' },
                              ]}
                            >
                              {item.type === 'dividend' ? 'Dividendo' : 'Staking'}
                            </Text>
                          </View>
                          <Text style={styles.incomeItemDate}>
                            {new Date(item.date).toLocaleDateString('es-ES', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </Text>
                          {item.notes ? (
                            <Text style={styles.incomeItemNotes} numberOfLines={1}>
                              {item.notes}
                            </Text>
                          ) : null}
                        </View>
                        <Text style={styles.incomeItemAmount}>+{formatCurrency(item.amount)}</Text>
                      </View>
                    )}
                  />
                ) : (
                  <View style={styles.incomeEmpty}>
                    <Banknote size={36} color={colors.textTertiary} />
                    <Text style={styles.emptyTitle}>Sin ingresos registrados</Text>
                    <Text style={styles.emptyText}>
                      Registra dividendos o recompensas de staking para esta posición
                    </Text>
                    <TouchableOpacity style={styles.emptyCTA} onPress={() => setIncomeView('form')}>
                      <Text style={styles.emptyCTAText}>Registrar primer ingreso</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </>
            ) : (
              <ScrollView style={styles.formScroll} showsVerticalScrollIndicator={false}>
                {/* Income type */}
                <View style={styles.formSection}>
                  <Text style={styles.formLabel}>Tipo</Text>
                  <View style={styles.typeRow}>
                    {(['dividend', 'staking'] as const).map((t) => (
                      <TouchableOpacity
                        key={t}
                        style={[
                          styles.typeChip,
                          incomeForm.type === t && {
                            backgroundColor: t === 'dividend' ? '#D97706' : '#8B5CF6',
                            borderColor: t === 'dividend' ? '#D97706' : '#8B5CF6',
                          },
                        ]}
                        onPress={() => setIncomeForm({ ...incomeForm, type: t })}
                        disabled={addPending}
                      >
                        <Text
                          style={[
                            styles.typeChipText,
                            incomeForm.type === t && styles.typeChipTextActive,
                          ]}
                        >
                          {t === 'dividend' ? 'Dividendo' : 'Staking'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Amount */}
                <View style={styles.formSection}>
                  <Text style={styles.formLabel}>Importe *</Text>
                  <View style={styles.priceInputRow}>
                    <Text style={styles.currencyPrefix}>
                      {incomeForm.currency === 'EUR' ? '€' : incomeForm.currency}
                    </Text>
                    <TextInput
                      style={styles.priceInput}
                      placeholder="0.00"
                      placeholderTextColor={colors.textTertiary}
                      value={incomeForm.amount}
                      onChangeText={(t) => setIncomeForm({ ...incomeForm, amount: t })}
                      keyboardType="decimal-pad"
                      editable={!addPending}
                    />
                  </View>
                </View>

                {/* Date */}
                <View style={styles.formSection}>
                  <Text style={styles.formLabel}>Fecha *</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.textTertiary}
                    value={incomeForm.date}
                    onChangeText={(t) => setIncomeForm({ ...incomeForm, date: t })}
                    editable={!addPending}
                  />
                </View>

                {/* Notes */}
                <View style={styles.formSection}>
                  <Text style={styles.formLabel}>Notas (opcional)</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="ej: Cobro Q1 2026"
                    placeholderTextColor={colors.textTertiary}
                    value={incomeForm.notes}
                    onChangeText={(t) => setIncomeForm({ ...incomeForm, notes: t })}
                    editable={!addPending}
                  />
                </View>

                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    (!incomeForm.amount || addPending) && styles.submitBtnDisabled,
                  ]}
                  onPress={handleIncomeSubmit}
                  disabled={!incomeForm.amount || addPending}
                  activeOpacity={0.85}
                >
                  {addPending ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.submitBtnText}>Guardar ingreso</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {/* Price Alerts Modal */}
      <Modal
        visible={alertsHolding !== null}
        animationType="slide"
        onRequestClose={handleCloseAlertsModal}
      >
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalContainer} edges={['top', 'left', 'right', 'bottom']}>
            <View style={styles.modalNav}>
              <TouchableOpacity
                onPress={alertView === 'form' ? () => setAlertView('list') : handleCloseAlertsModal}
                style={styles.backButton}
              >
                <ChevronLeft size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.modalNavTitle}>
                {alertsHolding?.name ?? alertsHolding?.symbol} —{' '}
                {alertView === 'form' ? 'Nueva alerta' : 'Alertas de precio'}
              </Text>
              <View style={{ width: 36 }} />
            </View>

            {alertView === 'list' ? (
              <>
                <View style={styles.incomeHeaderRow}>
                  <Text style={styles.alertsSubtitle}>
                    {priceAlerts.filter((a) => a.isActive).length} activa
                    {priceAlerts.filter((a) => a.isActive).length !== 1 ? 's' : ''}
                  </Text>
                  <TouchableOpacity
                    style={styles.addIncomeBtn}
                    onPress={() => setAlertView('form')}
                  >
                    <Plus size={14} color={colors.white} />
                    <Text style={styles.addIncomeBtnText}>Nueva</Text>
                  </TouchableOpacity>
                </View>

                {alertsLoading ? (
                  <View style={{ padding: spacing.xl }}>
                    <Skeleton height={64} borderRadius={radius.xl} marginBottom={spacing.md} />
                    <Skeleton height={64} borderRadius={radius.xl} />
                  </View>
                ) : priceAlerts.length === 0 ? (
                  <View style={styles.incomeEmpty}>
                    <Bell size={36} color={colors.textTertiary} />
                    <Text style={styles.emptyTitle}>Sin alertas configuradas</Text>
                    <Text style={styles.emptyText}>
                      Crea una alerta para recibir una notificación cuando el precio suba o baje de
                      tu objetivo
                    </Text>
                    <TouchableOpacity style={styles.emptyCTA} onPress={() => setAlertView('form')}>
                      <Text style={styles.emptyCTAText}>Crear primera alerta</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <FlatList
                    data={priceAlerts}
                    keyExtractor={(item) => item._id}
                    contentContainerStyle={{
                      paddingHorizontal: spacing.xl,
                      paddingTop: spacing.sm,
                    }}
                    renderItem={({ item }) => (
                      <AlertRow
                        alert={item}
                        colors={colors}
                        shadow={shadow}
                        onToggle={() =>
                          togglePriceAlert({ id: item._id, holdingId: item.holdingId })
                        }
                        onDelete={() =>
                          Alert.alert('Eliminar alerta', '¿Seguro que deseas eliminarla?', [
                            { text: 'Cancelar', style: 'cancel' },
                            {
                              text: 'Eliminar',
                              style: 'destructive',
                              onPress: () =>
                                deletePriceAlert({ id: item._id, holdingId: item.holdingId }),
                            },
                          ])
                        }
                      />
                    )}
                  />
                )}
              </>
            ) : (
              <ScrollView style={styles.formScroll} showsVerticalScrollIndicator={false}>
                {/* Condition */}
                <View style={styles.formSection}>
                  <Text style={styles.formLabel}>Condición</Text>
                  <View style={styles.typeRow}>
                    {(['above', 'below'] as const).map((c) => (
                      <TouchableOpacity
                        key={c}
                        style={[
                          styles.typeChip,
                          alertForm.condition === c && {
                            backgroundColor: c === 'above' ? colors.income : colors.expense,
                            borderColor: c === 'above' ? colors.income : colors.expense,
                          },
                        ]}
                        onPress={() => setAlertForm({ ...alertForm, condition: c })}
                        disabled={createAlertPending}
                      >
                        <Text
                          style={[
                            styles.typeChipText,
                            alertForm.condition === c && styles.typeChipTextActive,
                          ]}
                        >
                          {c === 'above' ? '↑ Supera' : '↓ Baja de'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {/* Target price */}
                <View style={styles.formSection}>
                  <Text style={styles.formLabel}>Precio objetivo *</Text>
                  <View style={styles.priceInputRow}>
                    <Text style={styles.currencyPrefix}>
                      {alertsHolding?.currency === 'EUR' ? '€' : (alertsHolding?.currency ?? '€')}
                    </Text>
                    <TextInput
                      style={styles.priceInput}
                      placeholder="0.00"
                      placeholderTextColor={colors.textTertiary}
                      value={alertForm.price}
                      onChangeText={(t) => setAlertForm({ ...alertForm, price: t })}
                      keyboardType="decimal-pad"
                      editable={!createAlertPending}
                    />
                  </View>
                  {alertsHolding?.currentPrice !== undefined && (
                    <Text style={styles.alertCurrentPrice}>
                      Precio actual: {(alertsHolding.currentPrice / 100).toFixed(2)}{' '}
                      {alertsHolding.currency}
                    </Text>
                  )}
                </View>

                <TouchableOpacity
                  style={[
                    styles.submitBtn,
                    (!alertForm.price || createAlertPending) && styles.submitBtnDisabled,
                  ]}
                  onPress={handleAlertSubmit}
                  disabled={!alertForm.price || createAlertPending}
                  activeOpacity={0.85}
                >
                  {createAlertPending ? (
                    <ActivityIndicator color={colors.white} />
                  ) : (
                    <Text style={styles.submitBtnText}>Guardar alerta</Text>
                  )}
                </TouchableOpacity>
              </ScrollView>
            )}
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>

      {/* Form Modal */}
      <Modal visible={formModalVisible} animationType="slide" onRequestClose={handleCloseModal}>
        <SafeAreaProvider>
          <SafeAreaView style={styles.modalContainer} edges={['top', 'left', 'right', 'bottom']}>
            <View style={styles.modalNav}>
              <TouchableOpacity
                onPress={handleCloseModal}
                disabled={isPending}
                style={styles.backButton}
              >
                <ChevronLeft size={20} color={colors.text} />
              </TouchableOpacity>
              <Text style={styles.modalNavTitle}>
                {editingHolding ? 'Editar posición' : 'Nueva posición'}
              </Text>
              <View style={{ width: 36 }} />
            </View>

            <ScrollView style={styles.formScroll} showsVerticalScrollIndicator={false}>
              {/* Asset type */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>Tipo de activo</Text>
                <View style={styles.typeRow}>
                  {(['crypto', 'stock', 'etf', 'bond'] as const).map((t) => (
                    <TouchableOpacity
                      key={t}
                      style={[
                        styles.typeChip,
                        formData.assetType === t && {
                          backgroundColor: ASSET_COLORS[t],
                          borderColor: ASSET_COLORS[t],
                        },
                      ]}
                      onPress={() => !editingHolding && setFormData({ ...formData, assetType: t })}
                      disabled={!!editingHolding || isPending}
                    >
                      <Text
                        style={[
                          styles.typeChipText,
                          formData.assetType === t && styles.typeChipTextActive,
                        ]}
                      >
                        {t.charAt(0).toUpperCase() + t.slice(1)}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              {/* Account */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>Cuenta</Text>
                <TouchableOpacity
                  style={styles.selectRow}
                  onPress={() => setShowAccountPicker(!showAccountPicker)}
                  disabled={isPending}
                >
                  <Text style={styles.selectText}>
                    {selectedAccount?.name || 'Seleccionar cuenta'}
                  </Text>
                  {selectedAccount && (
                    <Text style={styles.selectSub}>
                      {formatCurrency(selectedAccount.currentBalance)}
                    </Text>
                  )}
                </TouchableOpacity>
                {showAccountPicker && (
                  <FlatList
                    data={accounts}
                    keyExtractor={(item) => item._id}
                    scrollEnabled={false}
                    renderItem={({ item }) => (
                      <TouchableOpacity
                        style={[
                          styles.pickerItem,
                          formData.accountId === item._id && styles.pickerItemSelected,
                        ]}
                        onPress={() => {
                          setFormData({ ...formData, accountId: item._id });
                          setShowAccountPicker(false);
                        }}
                      >
                        <Text style={styles.pickerItemText}>{item.name}</Text>
                        <Text style={styles.pickerItemSub}>
                          {formatCurrency(item.currentBalance)}
                        </Text>
                      </TouchableOpacity>
                    )}
                  />
                )}
              </View>

              {/* Symbol */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>Símbolo *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="ej: BTC, AAPL"
                  placeholderTextColor={colors.textTertiary}
                  value={formData.symbol}
                  onChangeText={(t) => setFormData({ ...formData, symbol: t.toUpperCase() })}
                  editable={!isPending}
                />
              </View>

              {/* Quantity */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>Cantidad *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="0.00"
                  placeholderTextColor={colors.textTertiary}
                  value={formData.quantity}
                  onChangeText={(t) => setFormData({ ...formData, quantity: t })}
                  keyboardType="decimal-pad"
                  editable={!isPending}
                />
              </View>

              {/* Avg buy price */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>Precio promedio de compra *</Text>
                <View style={styles.priceInputRow}>
                  <Text style={styles.currencyPrefix}>€</Text>
                  <TextInput
                    style={styles.priceInput}
                    placeholder="0.00"
                    placeholderTextColor={colors.textTertiary}
                    value={formData.averageBuyPrice}
                    onChangeText={(t) => setFormData({ ...formData, averageBuyPrice: t })}
                    keyboardType="decimal-pad"
                    editable={!isPending}
                  />
                </View>
              </View>

              {/* Currency */}
              <View style={styles.formSection}>
                <Text style={styles.formLabel}>Moneda</Text>
                <View style={styles.selectRow}>
                  <Text style={styles.selectText}>{formData.currency}</Text>
                </View>
              </View>

              <TouchableOpacity
                style={[styles.submitBtn, (!isFormValid || isPending) && styles.submitBtnDisabled]}
                onPress={handleSubmit}
                disabled={!isFormValid || isPending}
                activeOpacity={0.85}
              >
                {isPending ? (
                  <ActivityIndicator color={colors.white} />
                ) : (
                  <Text style={styles.submitBtnText}>
                    {editingHolding ? 'Guardar cambios' : 'Crear posición'}
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </SafeAreaView>
        </SafeAreaProvider>
      </Modal>
    </SafeAreaView>
  );
}

function AlertRow({
  alert,
  colors,
  shadow,
  onToggle,
  onDelete,
}: {
  alert: PriceAlert;
  colors: ThemeColors;
  shadow: ReturnType<typeof getShadow>;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const isAbove = alert.condition === 'above';
  const conditionColor = isAbove ? colors.income : colors.expense;
  const priceFormatted = (alert.targetPrice / 100).toFixed(2);

  return (
    <View
      style={[
        alertRowStyles.row,
        { backgroundColor: colors.card, ...shadow.sm },
        !alert.isActive && { opacity: 0.55 },
      ]}
    >
      <View style={[alertRowStyles.conditionBadge, { backgroundColor: conditionColor + '18' }]}>
        <Text style={[alertRowStyles.conditionText, { color: conditionColor }]}>
          {isAbove ? '↑' : '↓'}
        </Text>
      </View>
      <View style={alertRowStyles.info}>
        <Text style={[alertRowStyles.label, { color: colors.text }]}>
          {isAbove ? 'Supera' : 'Baja de'}{' '}
          <Text style={{ color: conditionColor, fontWeight: '800' }}>
            {priceFormatted} {alert.currency}
          </Text>
        </Text>
        {alert.triggeredAt ? (
          <Text style={[alertRowStyles.sub, { color: colors.textTertiary }]}>
            Disparada {new Date(alert.triggeredAt).toLocaleDateString('es-ES')}
          </Text>
        ) : alert.isActive ? (
          <Text style={[alertRowStyles.sub, { color: colors.textTertiary }]}>Activa</Text>
        ) : (
          <Text style={[alertRowStyles.sub, { color: colors.textTertiary }]}>Pausada</Text>
        )}
      </View>
      <TouchableOpacity onPress={onToggle} style={alertRowStyles.iconBtn}>
        {alert.isActive ? (
          <Bell size={16} color={colors.primary} />
        ) : (
          <BellOff size={16} color={colors.textTertiary} />
        )}
      </TouchableOpacity>
      <TouchableOpacity
        onPress={onDelete}
        style={[alertRowStyles.iconBtn, { backgroundColor: colors.expenseLight }]}
      >
        <Trash2 size={14} color={colors.expense} />
      </TouchableOpacity>
    </View>
  );
}

const alertRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    gap: 10,
  },
  conditionBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  conditionText: {
    fontSize: 18,
    fontWeight: '800',
  },
  info: {
    flex: 1,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
  },
  sub: {
    fontSize: 12,
    marginTop: 2,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
});

function createStyles(colors: ThemeColors, shadow: ReturnType<typeof getShadow>) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingHorizontal: spacing.xl,
      paddingTop: spacing.xl,
      paddingBottom: spacing.md,
    },
    title: {
      fontSize: 28,
      fontWeight: '700',
      letterSpacing: -0.3,
      color: colors.text,
    },
    subtitle: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
      marginTop: 4,
    },
    addButton: {
      backgroundColor: colors.primary,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderRadius: radius.full,
      ...shadow.sm,
    },
    addButtonText: {
      color: colors.white,
      fontSize: 14,
      fontWeight: '700',
    },
    summaryCard: {
      marginHorizontal: spacing.xl,
      marginBottom: spacing.lg,
      padding: spacing.xl,
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      ...shadow.sm,
    },
    summaryRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.sm,
    },
    summaryLabel: {
      fontSize: 13,
      fontWeight: '500',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.3,
    },
    summaryTotal: {
      fontSize: 22,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: -0.5,
    },
    summaryDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginVertical: spacing.sm,
    },
    pnlContainer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    pnlValue: {
      fontSize: 16,
      fontWeight: '700',
    },
    distributionRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    distBadge: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
    },
    distBadgeText: {
      fontSize: 12,
      fontWeight: '700',
    },
    tabsRow: {
      paddingHorizontal: spacing.xl,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    tab: {
      paddingVertical: 8,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.card,
      ...shadow.sm,
    },
    tabActive: {
      backgroundColor: colors.primary,
    },
    tabText: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    tabTextActive: {
      color: colors.white,
    },
    holdingsList: {
      paddingHorizontal: spacing.xl,
    },
    holdingCard: {
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: spacing.lg,
      marginBottom: spacing.md,
      ...shadow.sm,
    },
    holdingTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    holdingTypeDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
      marginTop: 5,
    },
    holdingInfo: {
      flex: 1,
    },
    holdingSymbol: {
      fontSize: 17,
      fontWeight: '800',
      color: colors.text,
      letterSpacing: 0.2,
    },
    holdingDetails: {
      fontSize: 13,
      color: colors.textSecondary,
      marginTop: 3,
    },
    holdingRight: {
      alignItems: 'flex-end',
    },
    holdingValue: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.text,
    },
    holdingPnl: {
      fontSize: 12,
      fontWeight: '700',
      marginTop: 3,
    },
    holdingBottom: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: spacing.md,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    portfolioPct: {
      fontSize: 12,
      color: colors.textTertiary,
      fontWeight: '500',
    },
    holdingActions: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    actionBtn: {
      width: 32,
      height: 32,
      borderRadius: radius.sm,
      backgroundColor: colors.inputBg,
      justifyContent: 'center',
      alignItems: 'center',
    },
    emptyState: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: spacing.xxxl,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: '700',
      color: colors.text,
      marginBottom: spacing.sm,
    },
    emptyText: {
      fontSize: 14,
      color: colors.textSecondary,
      textAlign: 'center',
      marginBottom: spacing.xl,
    },
    emptyCTA: {
      backgroundColor: colors.primary,
      paddingHorizontal: spacing.xxl,
      paddingVertical: spacing.md,
      borderRadius: radius.full,
    },
    emptyCTAText: {
      color: colors.white,
      fontWeight: '700',
      fontSize: 15,
    },
    modalContainer: {
      flex: 1,
      backgroundColor: colors.bg,
    },
    modalNav: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
    },
    backButton: {
      width: 36,
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: colors.card,
      justifyContent: 'center',
      alignItems: 'center',
      ...shadow.sm,
    },
    modalNavTitle: {
      fontSize: 17,
      fontWeight: '600',
      color: colors.text,
    },
    formScroll: {
      flex: 1,
      paddingHorizontal: spacing.xl,
    },
    formSection: {
      marginBottom: spacing.xl,
    },
    formLabel: {
      fontSize: 12,
      fontWeight: '700',
      color: colors.textSecondary,
      textTransform: 'uppercase',
      letterSpacing: 0.5,
      marginBottom: spacing.sm,
    },
    typeRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    typeChip: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.card,
      alignItems: 'center',
    },
    typeChipText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    typeChipTextActive: {
      color: colors.white,
    },
    selectRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: 15,
      ...shadow.sm,
    },
    selectText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.text,
    },
    selectSub: {
      fontSize: 13,
      color: colors.textSecondary,
    },
    input: {
      backgroundColor: colors.card,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: 15,
      fontSize: 15,
      color: colors.text,
      fontWeight: '500',
      ...shadow.sm,
    },
    submitBtn: {
      backgroundColor: colors.primary,
      borderRadius: radius.full,
      paddingVertical: 17,
      alignItems: 'center',
      marginTop: spacing.sm,
      marginBottom: spacing.xxl,
      ...shadow.md,
    },
    submitBtnDisabled: {
      backgroundColor: colors.textTertiary,
      shadowOpacity: 0,
    },
    submitBtnText: {
      color: colors.white,
      fontSize: 17,
      fontWeight: '700',
    },
    priceInputRow: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.md,
      paddingHorizontal: spacing.lg,
      ...shadow.sm,
    },
    currencyPrefix: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.primary,
      marginRight: spacing.sm,
    },
    priceInput: {
      flex: 1,
      paddingVertical: 15,
      fontSize: 15,
      color: colors.text,
      fontWeight: '500',
    },
    pickerItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingVertical: spacing.md,
      paddingHorizontal: spacing.lg,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
      backgroundColor: colors.card,
    },
    pickerItemSelected: {
      backgroundColor: colors.primaryLight,
    },
    pickerItemText: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.text,
    },
    pickerItemSub: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    incomeHeaderRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.md,
    },
    incomeYtdBadge: {
      backgroundColor: '#D9770618',
      paddingHorizontal: spacing.md,
      paddingVertical: 6,
      borderRadius: radius.full,
    },
    incomeYtdText: {
      fontSize: 13,
      fontWeight: '700',
      color: '#D97706',
    },
    addIncomeBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.primary,
      paddingHorizontal: spacing.md,
      paddingVertical: 8,
      borderRadius: radius.full,
      ...shadow.sm,
    },
    addIncomeBtnText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.white,
    },
    incomeItem: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      backgroundColor: colors.card,
      borderRadius: radius.xl,
      padding: spacing.lg,
      marginBottom: spacing.md,
      ...shadow.sm,
    },
    incomeItemLeft: {
      flex: 1,
      gap: 4,
    },
    incomeTypeBadge: {
      alignSelf: 'flex-start',
      paddingHorizontal: spacing.sm,
      paddingVertical: 3,
      borderRadius: radius.full,
    },
    incomeTypeBadgeText: {
      fontSize: 11,
      fontWeight: '700',
    },
    incomeItemDate: {
      fontSize: 13,
      color: colors.textSecondary,
      fontWeight: '500',
    },
    incomeItemNotes: {
      fontSize: 12,
      color: colors.textTertiary,
    },
    incomeItemAmount: {
      fontSize: 16,
      fontWeight: '700',
      color: '#D97706',
      marginLeft: spacing.md,
    },
    incomeEmpty: {
      alignItems: 'center',
      paddingVertical: 48,
      paddingHorizontal: spacing.xxxl,
      gap: spacing.md,
    },
    alertsSubtitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    alertCurrentPrice: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
  });
}
