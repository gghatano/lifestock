import React, { useState } from 'react';
import { Plus, Heart, Brain, DollarSign, Clock, LogOut, ArrowRight, Edit2, Trash2, Settings, Flame, Bell, BellOff, Check } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { useHabits } from '../hooks/useHabits';
import { useMockHabits } from '../hooks/useMockData';
import { useCustomHabits, useMockCustomHabits } from '../hooks/useCustomHabits';
import { useUserPreferences, useMockUserPreferences } from '../hooks/useUserPreferences';
import { useReminder } from '../hooks/useReminder';
import CustomHabitModal from './CustomHabitModal';
import { habitTypes, calculateTotalAssetValue, calculateLifeMinutes } from '../utils/habitTypes';

const HealthAssetTracker = ({ user, onLogout }) => {
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [activeTab, setActiveTab] = useState('record');
  const [processingHabit, setProcessingHabit] = useState(null);
  const [celebration, setCelebration] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedStatCategory, setSelectedStatCategory] = useState('all');

  // カスタム習慣モーダル関連
  const [showCustomHabitModal, setShowCustomHabitModal] = useState(false);
  const [editingCustomHabit, setEditingCustomHabit] = useState(null);
  const [customHabitLoading, setCustomHabitLoading] = useState(false);

  // モックモードとFirebaseモードの切り替え
  const isMockMode = import.meta.env.VITE_MOCK_MODE === 'true';
  const habitsHook = isMockMode ? useMockHabits : useHabits;
  const customHabitsHook = isMockMode ? useMockCustomHabits : useCustomHabits;
  
  const { 
    habits, 
    assets, 
    loading, 
    error, 
    addHabits,
    removeHabits, 
    getHabitsForDate, 
    getStats, 
    getAssetTrendData 
  } = habitsHook(user?.uid);

  const {
    customHabits,
    loading: customHabitsLoading,
    error: customHabitsError,
    addCustomHabit,
    updateCustomHabit,
    deleteCustomHabit,
    getCustomHabitsAsHabitTypes
  } = customHabitsHook(user?.uid);

  // ユーザー設定
  const userPreferencesHook = isMockMode ? useMockUserPreferences : useUserPreferences;
  const {
    preferences,
    loading: preferencesLoading,
    error: preferencesError,
    disableDefaultHabit,
    enableDefaultHabit,
    isDefaultHabitDisabled
  } = userPreferencesHook(user?.uid);

  // リマインダー
  const {
    enabled: reminderEnabled,
    time: reminderTime,
    permission: notificationPermission,
    toggleReminder,
    setReminderTime,
  } = useReminder(user?.uid);

  // 全習慣タイプ（既存 + カスタム）- 無効化された習慣を除外
  const enabledDefaultHabits = Object.fromEntries(
    Object.entries(habitTypes).filter(([key, habit]) => !isDefaultHabitDisabled(key))
  );
  const allHabitTypes = { ...enabledDefaultHabits, ...getCustomHabitsAsHabitTypes() };

  // 今日実行済みの習慣タイプを取得
  const todayCompletedHabits = getHabitsForDate(selectedDate).map(h => h.type);
  const todayHabitRecords = getHabitsForDate(selectedDate);

  // ワンタップで習慣を即時保存/削除
  const toggleHabit = async (habitType) => {
    if (processingHabit) return;
    const isCompleted = todayCompletedHabits.includes(habitType);

    setProcessingHabit(habitType);
    try {
      if (isCompleted) {
        const habitToRemove = todayHabitRecords.find(h => h.type === habitType);
        if (habitToRemove) {
          await removeHabits([habitToRemove]);
        }
      } else {
        await addHabits([{
          id: `temp-${Date.now()}`,
          type: habitType,
          duration: 1,
          date: selectedDate,
        }]);
        triggerCelebration(habitType);
      }
    } catch (error) {
      console.error('toggleHabit failed:', error);
      alert(`保存に失敗しました: ${error.message}`);
    } finally {
      setProcessingHabit(null);
    }
  };

  // タップ時の小さな祝福フィードバック
  const triggerCelebration = (habitType) => {
    const config = allHabitTypes[habitType];
    if (!config) return;
    setCelebration({
      key: `${habitType}-${Date.now()}`,
      icon: config.icon,
      name: config.name,
    });
    setTimeout(() => setCelebration(null), 1200);
  };

  const todayHabits = getHabitsForDate(selectedDate);
  const stats = getStats();
  const trendData = getAssetTrendData();

  // 今日の累積健康寿命延伸（分）
  const todayLifeMinutes = todayHabits.reduce((sum, habit) => {
    return sum + calculateLifeMinutes(habit.value?.lifeDays || 0);
  }, 0);

  // 今日の累積資産増加
  const todayAssetIncrease = todayHabits.reduce((sum, habit) => {
    return sum + calculateTotalAssetValue(habit.value || {});
  }, 0);

  // 連続記録を計算
  const calculateStreaks = () => {
    if (!habits || habits.length === 0) return { current: 0, longest: 0 };
    
    // 日付でソート（新しい順）
    const sortedDates = [...new Set(habits.map(h => h.date))].sort((a, b) => 
      new Date(b) - new Date(a)
    );
    
    if (sortedDates.length === 0) return { current: 0, longest: 0 };
    
    let currentStreak = 0;
    let longestStreak = 0;
    let tempStreak = 1;
    
    // 今日の日付
    const today = new Date().toISOString().split('T')[0];
    
    // 現在の連続記録を計算
    if (sortedDates[0] === today || sortedDates[0] === new Date(Date.now() - 86400000).toISOString().split('T')[0]) {
      currentStreak = 1;
      for (let i = 1; i < sortedDates.length; i++) {
        const prevDate = new Date(sortedDates[i - 1]);
        const currDate = new Date(sortedDates[i]);
        const diffDays = Math.floor((prevDate - currDate) / (1000 * 60 * 60 * 24));
        
        if (diffDays === 1) {
          currentStreak++;
        } else {
          break;
        }
      }
    }
    
    // 最長連続記録を計算
    tempStreak = 1;
    for (let i = 1; i < sortedDates.length; i++) {
      const prevDate = new Date(sortedDates[i - 1]);
      const currDate = new Date(sortedDates[i]);
      const diffDays = Math.floor((prevDate - currDate) / (1000 * 60 * 60 * 24));
      
      if (diffDays === 1) {
        tempStreak++;
        longestStreak = Math.max(longestStreak, tempStreak);
      } else {
        tempStreak = 1;
      }
    }
    longestStreak = Math.max(longestStreak, tempStreak);
    
    return { current: currentStreak, longest: longestStreak };
  };

  // 曜日別統計を計算
  const calculateWeekdayStats = () => {
    if (!habits || habits.length === 0) return [];
    
    const weekdays = ['日', '月', '火', '水', '木', '金', '土'];
    const weekdayData = weekdays.map((day, index) => ({
      day,
      dayIndex: index,
      count: 0,
      habits: {}
    }));
    
    // 選択されたカテゴリーでフィルタリング
    const filteredHabits = selectedStatCategory === 'all' 
      ? habits 
      : habits.filter(h => h.type === selectedStatCategory);
    
    filteredHabits.forEach(habit => {
      const date = new Date(habit.date);
      const dayIndex = date.getDay();
      weekdayData[dayIndex].count++;
      
      // 習慣タイプ別の集計
      if (!weekdayData[dayIndex].habits[habit.type]) {
        weekdayData[dayIndex].habits[habit.type] = 0;
      }
      weekdayData[dayIndex].habits[habit.type]++;
    });
    
    // 最大値を見つける（グラフのスケール用）
    const maxCount = Math.max(...weekdayData.map(d => d.count));
    
    return weekdayData.map(data => ({
      ...data,
      percentage: maxCount > 0 ? (data.count / maxCount) * 100 : 0
    }));
  };

  const streaks = calculateStreaks();
  const weekdayStats = calculateWeekdayStats();

  // カスタム習慣の管理機能
  const handleAddCustomHabit = () => {
    setEditingCustomHabit(null);
    setShowCustomHabitModal(true);
  };

  const handleEditCustomHabit = (habit) => {
    setEditingCustomHabit(habit);
    setShowCustomHabitModal(true);
  };

  const handleDeleteCustomHabit = async (habitId, habitName) => {
    if (!confirm(`「${habitName}」を削除しますか？\n\n削除すると、この習慣の記録は残りますが、編集や新規記録ができなくなります。`)) {
      return;
    }

    try {
      await deleteCustomHabit(habitId);
      setShowSuccessMessage(true);
      setTimeout(() => setShowSuccessMessage(false), 3000);
    } catch (error) {
      alert(`削除に失敗しました: ${error.message}`);
    }
  };

  // デフォルト習慣の編集
  const handleEditDefaultHabit = (habitKey, habitConfig) => {
    console.log('handleEditDefaultHabit called:', { habitKey, habitConfig });
    // デフォルト習慣をカスタム習慣として複製してモーダルを開く
    const customHabitData = {
      name: habitConfig.name,
      icon: habitConfig.icon,
      category: habitConfig.category,
      lifeDays: habitConfig.lifeDays || 0,
      medicalSavings: habitConfig.medicalSavings || 0,
      skillAssets: habitConfig.skillAssets || 0,
      focusHours: habitConfig.focusHours || 0,
      description: habitConfig.description,
      detail: habitConfig.detail,
      isEditingDefault: true,
      originalDefaultKey: habitKey
    };
    console.log('Setting editing custom habit:', customHabitData);
    setEditingCustomHabit(customHabitData);
    setShowCustomHabitModal(true);
  };

  // デフォルト習慣の削除（無効化）
  const handleDeleteDefaultHabit = async (habitKey, habitName) => {
    console.log('handleDeleteDefaultHabit called:', { habitKey, habitName });
    if (!confirm(`「${habitName}」を無効化しますか？\n\n無効化すると習慣リストから非表示になりますが、過去の記録は残ります。設定から再度有効化できます。`)) {
      return;
    }

    try {
      console.log('Calling disableDefaultHabit:', habitKey);
      await disableDefaultHabit(habitKey);
      setShowSuccessMessage(true);
      setTimeout(() => setShowSuccessMessage(false), 3000);
    } catch (error) {
      console.error('handleDeleteDefaultHabit error:', error);
      alert(`無効化に失敗しました: ${error.message}`);
    }
  };

  const handleSaveCustomHabit = async (formData) => {
    setCustomHabitLoading(true);
    try {
      if (editingCustomHabit?.isEditingDefault) {
        // デフォルト習慣を編集している場合：新しいカスタム習慣として保存＋元の無効化
        const { isEditingDefault, originalDefaultKey, ...cleanFormData } = formData;
        await addCustomHabit(cleanFormData);
        await disableDefaultHabit(originalDefaultKey);
      } else if (editingCustomHabit) {
        // 既存のカスタム習慣を更新
        await updateCustomHabit(editingCustomHabit.id, formData);
      } else {
        // 新しいカスタム習慣を追加
        await addCustomHabit(formData);
      }
      setShowCustomHabitModal(false);
      setEditingCustomHabit(null);
    } catch (error) {
      throw error;
    } finally {
      setCustomHabitLoading(false);
    }
  };

  // 統計データのフィルタリング
  const getFilteredStats = () => {
    if (selectedStatCategory === 'all') {
      return {
        habits: habits || [],
        title: '全習慣',
        data: trendData || []
      };
    }
    
    const filteredHabits = (habits || []).filter(h => h && h.type === selectedStatCategory);
    const habitConfig = habitTypes[selectedStatCategory];
    
    return {
      habits: filteredHabits,
      title: habitConfig?.name || '選択された習慣',
      data: getHabitSpecificTrendData(selectedStatCategory)
    };
  };

  // 特定習慣の推移データ生成
  const getHabitSpecificTrendData = (habitType) => {
    const filteredHabits = habits.filter(h => h && h.type === habitType);
    
    const dateGroups = {};
    let cumulativeCount = 0;
    
    const sortedHabits = [...filteredHabits].sort((a, b) => {
      const dateA = a && a.date ? new Date(a.date) : new Date(0);
      const dateB = b && b.date ? new Date(b.date) : new Date(0);
      return dateA - dateB;
    });
    
    sortedHabits.forEach(habit => {
      if (!habit || !habit.date) {
        return;
      }
      
      const date = habit.date;
      cumulativeCount++;
      dateGroups[date] = cumulativeCount;
    });

    return Object.entries(dateGroups).map(([date, count]) => ({
      date: new Date(date).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }),
      totalValue: count,
      count: count
    }));
  };

  if (loading || customHabitsLoading || preferencesLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-gray-600">データを読み込み中...</p>
        </div>
      </div>
    );
  }

  const filteredStats = getFilteredStats();

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-purple-50 p-2 sm:p-4">
      <div className="max-w-md mx-auto bg-white rounded-2xl shadow-xl overflow-hidden relative">
        {/* ヘッダー（コンパクト1行） */}
        <div className="bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-3 text-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <h1 className="text-lg font-bold tracking-tight">LifeStock</h1>
              {streaks.current > 0 && (
                <span className="inline-flex items-center gap-1 bg-white/20 rounded-full px-2 py-0.5 text-xs font-medium">
                  <Flame size={12} />
                  {streaks.current}日連続
                </span>
              )}
              {isMockMode && (
                <span className="text-[10px] bg-yellow-400 text-yellow-900 px-1.5 py-0.5 rounded-full">
                  DEMO
                </span>
              )}
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setShowSettings(true)}
                className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                title="設定"
              >
                <Settings size={18} />
              </button>
              {user?.photoURL && (
                <img
                  src={user.photoURL}
                  alt={user?.displayName}
                  className="w-7 h-7 rounded-full border border-white/30"
                  onError={(e) => { e.target.style.display = 'none'; }}
                />
              )}
              <button
                onClick={onLogout}
                className="p-1.5 hover:bg-white/20 rounded-lg transition-colors"
                title="ログアウト"
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </div>

        {/* タップ祝福オーバーレイ */}
        {celebration && (
          <div
            key={celebration.key}
            className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"
          >
            <div className="bg-white/95 shadow-xl rounded-full px-5 py-3 flex items-center gap-2 animate-celebrate">
              <span className="text-3xl">{celebration.icon}</span>
              <span className="font-bold text-green-600">+1 {celebration.name}</span>
            </div>
          </div>
        )}

        {/* エラー表示 */}
        {(error || customHabitsError) && (
          <div className="bg-red-50 border-l-4 border-red-400 p-3 m-3">
            <p className="text-red-700 text-sm">{error || customHabitsError}</p>
          </div>
        )}

        {/* タブナビゲーション */}
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('record')}
            className={`flex-1 py-3 px-4 text-center font-medium ${
              activeTab === 'record' 
                ? 'border-b-2 border-blue-500 text-blue-600' 
                : 'text-gray-500'
            }`}
          >
            記録
          </button>
          <button
            onClick={() => setActiveTab('assets')}
            className={`flex-1 py-3 px-4 text-center font-medium ${
              activeTab === 'assets' 
                ? 'border-b-2 border-blue-500 text-blue-600' 
                : 'text-gray-500'
            }`}
          >
            資産
          </button>
          <button
            onClick={() => setActiveTab('stats')}
            className={`flex-1 py-3 px-4 text-center font-medium ${
              activeTab === 'stats' 
                ? 'border-b-2 border-blue-500 text-blue-600' 
                : 'text-gray-500'
            }`}
          >
            統計
          </button>
        </div>

        {/* 記録タブ */}
        {activeTab === 'record' && (
          <div className="p-4 sm:p-5">
            {/* 今日のサマリー */}
            <div className="mb-4">
              <div className="flex items-center justify-between mb-2">
                <div>
                  <div className="text-xs text-gray-500">
                    {selectedDate === new Date().toISOString().split('T')[0]
                      ? '今日の進捗'
                      : `${selectedDate} の進捗`}
                  </div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-2xl font-bold text-gray-800">
                      {todayHabits.length}
                    </span>
                    <span className="text-sm text-gray-400">
                      / {Object.keys(allHabitTypes).length}
                    </span>
                  </div>
                </div>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="border border-gray-300 rounded-lg px-2 py-1 text-xs"
                />
              </div>

              {/* プログレスバー */}
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-blue-500 to-purple-500 rounded-full transition-all duration-500"
                  style={{
                    width: `${Object.keys(allHabitTypes).length > 0
                      ? (todayHabits.length / Object.keys(allHabitTypes).length) * 100
                      : 0}%`,
                  }}
                />
              </div>

              {todayHabits.length > 0 && (
                <div className="flex items-center gap-3 mt-2 text-xs text-gray-600">
                  <span className="inline-flex items-center gap-1">
                    <Heart size={12} className="text-pink-500" />
                    +{todayLifeMinutes}分
                  </span>
                  {todayAssetIncrease > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <DollarSign size={12} className="text-green-500" />
                      +¥{todayAssetIncrease.toLocaleString()}
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* 編集モードトグル */}
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-gray-700">習慣</h3>
              <button
                onClick={() => setEditMode((v) => !v)}
                className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                  editMode
                    ? 'bg-purple-100 border-purple-300 text-purple-700'
                    : 'bg-white border-gray-300 text-gray-600 hover:bg-gray-50'
                }`}
              >
                {editMode ? '編集中（タップで完了）' : '習慣を編集'}
              </button>
            </div>

            {/* 習慣ボタン（ワンタップ即保存） */}
            <div className="grid grid-cols-2 gap-3 mb-4">
              {Object.entries(allHabitTypes).map(([habitKey, habit]) => {
                const isCompleted = todayCompletedHabits.includes(habitKey);
                const isProcessing = processingHabit === habitKey;

                const buttonStyle = isCompleted
                  ? 'bg-gradient-to-br from-green-400 to-emerald-500 text-white border-transparent shadow-lg'
                  : 'bg-white text-gray-700 border-gray-200 hover:border-blue-300 hover:bg-blue-50';

                return (
                  <div key={habitKey} className="relative">
                    <button
                      onClick={() => !editMode && toggleHabit(habitKey)}
                      disabled={editMode || isProcessing}
                      className={`w-full p-3 rounded-xl font-medium shadow-sm border-2 transform transition-all active:scale-95 ${buttonStyle} ${
                        editMode ? 'opacity-70' : 'hover:scale-[1.02]'
                      } ${isProcessing ? 'opacity-60' : ''}`}
                    >
                      <div className="flex items-start justify-between mb-1">
                        <span className="text-2xl">{habit.icon}</span>
                        {isCompleted && (
                          <span className="bg-white/30 rounded-full p-0.5">
                            <Check size={14} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-left">{habit.name}</div>
                      <div className={`text-[10px] mt-0.5 text-left ${isCompleted ? 'text-white/80' : 'text-gray-400'}`}>
                        {habit.description}
                      </div>
                    </button>

                    {/* 編集モード時のみ編集・削除ボタンを表示 */}
                    {editMode && (
                      <div className="absolute top-1 right-1 flex space-x-1 z-10">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (habit.isCustom) {
                              const customHabit = customHabits.find(h => h.id === habit.customId);
                              if (customHabit) handleEditCustomHabit(customHabit);
                            } else {
                              handleEditDefaultHabit(habitKey, habit);
                            }
                          }}
                          className="p-1 bg-white hover:bg-gray-100 rounded-full shadow-md transition-all"
                          title="編集"
                        >
                          <Edit2 size={12} className="text-gray-600" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (habit.isCustom) {
                              const customHabit = customHabits.find(h => h.id === habit.customId);
                              if (customHabit) handleDeleteCustomHabit(habit.customId, customHabit.name);
                            } else {
                              handleDeleteDefaultHabit(habitKey, habit.name);
                            }
                          }}
                          className="p-1 bg-white hover:bg-gray-100 rounded-full shadow-md transition-all"
                          title={habit.isCustom ? "削除" : "無効化"}
                        >
                          <Trash2 size={12} className="text-red-500" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* カスタム習慣追加ボタン */}
            <button
              onClick={handleAddCustomHabit}
              className="w-full p-3 mb-4 border-2 border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:border-purple-400 hover:text-purple-600 transition-all flex items-center justify-center space-x-2"
            >
              <Plus size={16} />
              <span>新しい習慣を追加</span>
            </button>

            {/* 全完了お祝い */}
            {todayHabits.length > 0 && todayHabits.length === Object.keys(allHabitTypes).length && (
              <div className="bg-gradient-to-r from-yellow-100 to-orange-100 border border-yellow-300 rounded-xl p-4 mb-4 text-center">
                <div className="text-3xl mb-1">🎉</div>
                <div className="font-bold text-orange-700">今日のすべての習慣を達成！</div>
                <div className="text-xs text-orange-600 mt-1">この調子で続けましょう</div>
              </div>
            )}

            {/* 資産確認ボタン */}
            {todayHabits.length > 0 && (
              <button
                onClick={() => setActiveTab('assets')}
                className="w-full bg-gradient-to-r from-purple-500 to-pink-500 hover:from-purple-600 hover:to-pink-600 text-white font-bold py-3 px-6 rounded-xl shadow-lg transform transition-all hover:scale-[1.02] active:scale-95 flex items-center justify-center space-x-2"
              >
                <span>未来資産を確認</span>
                <ArrowRight size={18} />
              </button>
            )}
          </div>
        )}

        {/* 資産タブ */}
        {activeTab === 'assets' && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-6">あなたの未来資産</h2>
            
            {/* 総資産価値 */}
            <div className="mb-6 p-6 bg-gradient-to-r from-yellow-400 to-orange-500 rounded-xl text-white text-center relative">
              <div className="text-lg font-bold mb-2">総資産価値</div>
              <div className="text-4xl font-bold">
                ¥{calculateTotalAssetValue(assets).toLocaleString()}
              </div>
              <div className="text-sm opacity-90 mt-2">
                あなたの努力が生み出した価値
              </div>
              {todayAssetIncrease > 0 && (
                <div className="absolute top-2 right-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full">
                  +¥{todayAssetIncrease.toLocaleString()}
                </div>
              )}
            </div>
            
            <div className="space-y-4">
              <div className="asset-card bg-gradient-to-r from-red-400 to-pink-500 relative">
                <div className="flex items-center mb-2">
                  <Heart className="mr-2" size={24} />
                  <span className="font-bold">健康寿命</span>
                </div>
                <div className="text-3xl font-bold">+{calculateLifeMinutes(assets.lifeDays || 0)}分</div>
                <div className="text-sm opacity-90">習慣による寿命延伸</div>
                {todayLifeMinutes > 0 && (
                  <div className="absolute top-2 right-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full">
                    +{todayLifeMinutes}分
                  </div>
                )}
              </div>

              <div className="asset-card bg-gradient-to-r from-green-400 to-green-500 relative">
                <div className="flex items-center mb-2">
                  <DollarSign className="mr-2" size={24} />
                  <span className="font-bold">医療費削減</span>
                </div>
                <div className="text-3xl font-bold">¥{(assets.medicalSavings || 0).toLocaleString()}</div>
                <div className="text-sm opacity-90">予防効果による節約</div>
                {todayHabits.some(h => h.value?.medicalSavings) && (
                  <div className="absolute top-2 right-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full">
                    +¥{todayHabits.reduce((sum, h) => sum + (h.value?.medicalSavings || 0), 0)}
                  </div>
                )}
              </div>

              <div className="asset-card bg-gradient-to-r from-blue-400 to-blue-500 relative">
                <div className="flex items-center mb-2">
                  <Brain className="mr-2" size={24} />
                  <span className="font-bold">スキル資産</span>
                </div>
                <div className="text-3xl font-bold">¥{(assets.skillAssets || 0).toLocaleString()}</div>
                <div className="text-sm opacity-90">将来収入期待値</div>
                {todayHabits.some(h => h.value?.skillAssets) && (
                  <div className="absolute top-2 right-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full">
                    +¥{todayHabits.reduce((sum, h) => sum + (h.value?.skillAssets || 0), 0)}
                  </div>
                )}
              </div>

              <div className="asset-card bg-gradient-to-r from-purple-400 to-purple-500 relative">
                <div className="flex items-center mb-2">
                  <Clock className="mr-2" size={24} />
                  <span className="font-bold">集中時間資産</span>
                </div>
                <div className="text-3xl font-bold">{(assets.focusHours || 0).toFixed(1)}時間</div>
                <div className="text-sm opacity-90">蓄積された集中力</div>
                {todayHabits.some(h => h.value?.focusHours) && (
                  <div className="absolute top-2 right-2 bg-green-500 text-white text-xs px-2 py-1 rounded-full">
                    +{todayHabits.reduce((sum, h) => sum + (h.value?.focusHours || 0), 0).toFixed(1)}h
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* 統計タブ */}
        {activeTab === 'stats' && (
          <div className="p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-6">継続統計</h2>
            
            {/* カテゴリー選択 */}
            <div className="mb-6">
              <label className="text-sm text-gray-600 mb-2 block">表示する習慣</label>
              <select
                value={selectedStatCategory}
                onChange={(e) => setSelectedStatCategory(e.target.value)}
                className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="all">全ての習慣</option>
                {Object.entries(allHabitTypes).map(([key, habit]) => (
                  <option key={key} value={key}>
                    {habit.icon} {habit.name}
                  </option>
                ))}
              </select>
            </div>
            
            {/* 基本統計 */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="bg-orange-50 p-4 rounded-xl text-center relative overflow-hidden">
                <div className="absolute top-0 right-0 w-20 h-20 bg-orange-100 rounded-full -mr-10 -mt-10 opacity-50"></div>
                <div className="relative z-10">
                  <div className="text-2xl font-bold text-orange-600">
                    {streaks.current}
                  </div>
                  <div className="text-sm text-orange-800">現在の連続記録</div>
                  {streaks.longest > 0 && (
                    <div className="text-xs text-orange-600 mt-1">
                      最長: {streaks.longest}日
                    </div>
                  )}
                </div>
              </div>
              <div className="bg-green-50 p-4 rounded-xl text-center">
                <div className="text-2xl font-bold text-green-600">
                  {selectedStatCategory === 'all' 
                    ? (habits ? habits.length : 0)
                    : (habits ? habits.filter(h => h.type === selectedStatCategory).length : 0)
                  }
                </div>
                <div className="text-sm text-green-800">
                  {selectedStatCategory === 'all' ? '総実行回数' : '実行回数'}
                </div>
              </div>
            </div>
            
            {/* グラフ表示エリア */}
            {filteredStats.data && filteredStats.data.length > 0 ? (
              <div className="mb-6">
                <h3 className="font-bold text-gray-800 mb-3">
                  {filteredStats.title}の推移
                </h3>
                <div className="bg-white rounded-xl p-4 shadow-sm" style={{ height: '200px' }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={filteredStats.data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                      <XAxis 
                        dataKey="date" 
                        fontSize={12}
                        tick={{ fill: '#666' }}
                      />
                      <YAxis 
                        fontSize={12}
                        tick={{ fill: '#666' }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: 'rgba(255, 255, 255, 0.95)',
                          border: '1px solid #e0e0e0',
                          borderRadius: '8px'
                        }}
                      />
                      <Line 
                        type="monotone" 
                        dataKey={selectedStatCategory === 'all' ? 'totalValue' : 'count'}
                        stroke="#3B82F6" 
                        strokeWidth={2}
                        dot={{ fill: '#3B82F6', r: 4 }}
                        name={selectedStatCategory === 'all' ? '総資産価値' : '実行回数'}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            ) : (
              <div className="bg-gray-50 rounded-xl p-8 mb-6 text-center">
                <p className="text-gray-500">データがまだありません</p>
                <p className="text-gray-400 text-sm mt-2">習慣を記録すると、グラフが表示されます</p>
              </div>
            )}
            
            {/* 習慣別実行回数 */}
            <div className="bg-gray-50 rounded-xl p-4">
              <h3 className="font-bold text-gray-800 mb-3">習慣別実行回数</h3>
              {habits && habits.length > 0 ? (
                Object.entries(allHabitTypes)
                  .map(([key, habit]) => {
                    const count = habits.filter(h => h && h.type === key).length;
                    const totalInputDays = getStats().totalDays;
                    const percentage = totalInputDays > 0 
                      ? Math.round((count / totalInputDays) * 100) 
                      : 0;
                    return { key, habit, count, percentage };
                  })
                  .filter(item => item.count > 0)
                  .sort((a, b) => b.count - a.count)
                  .map(({ key, habit, count, percentage }, index) => (
                    <div key={key} className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <div className="flex items-center">
                          <span className="text-lg mr-2">{habit.icon}</span>
                          <span className="font-medium">{habit.name}</span>
                          {index === 0 && (
                            <span className="ml-2 text-xs bg-yellow-400 text-yellow-800 px-2 py-0.5 rounded-full">
                              TOP
                            </span>
                          )}
                        </div>
                        <div className="text-right">
                          <span className="font-bold text-blue-600">{count}回</span>
                          <span className="text-xs text-gray-500 ml-1">({percentage}%)</span>
                        </div>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div 
                          className="bg-gradient-to-r from-blue-500 to-blue-600 h-2 rounded-full transition-all duration-300"
                          style={{ width: `${percentage}%` }}
                        />
                      </div>
                    </div>
                  ))
              ) : (
                <p className="text-gray-500 text-center py-4">
                  習慣を記録して統計を確認しましょう
                </p>
              )}
            </div>
            
            {/* 曜日別傾向分析 */}
            {weekdayStats.some(d => d.count > 0) && (
              <div className="mt-6">
                <h3 className="font-bold text-gray-800 mb-4">曜日別傾向分析</h3>
                <div className="bg-white rounded-xl p-4 shadow-sm">
                  <div className="grid grid-cols-7 gap-2">
                    {weekdayStats.map((data, index) => {
                      const isToday = new Date().getDay() === index;
                      const hasData = data.count > 0;
                      
                      return (
                        <div key={data.day} className="text-center">
                          <div className={`text-sm font-medium mb-2 ${
                            isToday ? 'text-blue-600 font-bold' : 'text-gray-600'
                          }`}>
                            {data.day}
                          </div>
                          <div className="relative h-24 bg-gray-100 rounded-lg overflow-hidden">
                            {hasData && (
                              <div 
                                className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-blue-500 to-blue-400 transition-all duration-500"
                                style={{ height: `${data.percentage}%` }}
                              >
                                <div className="absolute inset-0 flex items-center justify-center">
                                  <span className="text-white text-xs font-bold">
                                    {data.count}
                                  </span>
                                </div>
                              </div>
                            )}
                            {!hasData && (
                              <div className="h-full flex items-center justify-center">
                                <span className="text-gray-400 text-xs">0</span>
                              </div>
                            )}
                          </div>
                          {isToday && (
                            <div className="mt-1">
                              <div className="w-2 h-2 bg-blue-600 rounded-full mx-auto"></div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  
                  {/* 曜日別の最も多い習慣 */}
                  {selectedStatCategory === 'all' && (
                    <div className="mt-4 pt-4 border-t border-gray-200">
                      <div className="text-sm text-gray-600 mb-2">曜日別の人気習慣</div>
                      <div className="grid grid-cols-7 gap-1 text-xs">
                        {weekdayStats.map((data) => {
                          const topHabit = Object.entries(data.habits)
                            .sort(([,a], [,b]) => b - a)[0];
                          
                          return (
                            <div key={data.day} className="text-center">
                              {topHabit ? (
                                <div className="text-lg" title={allHabitTypes[topHabit[0]]?.name}>
                                  {allHabitTypes[topHabit[0]]?.icon || '📝'}
                                </div>
                              ) : (
                                <div className="text-gray-300">-</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  
                  <div className="mt-3 text-xs text-gray-500 text-center">
                    {weekdayStats.reduce((max, d) => d.count > max.count ? d : max).day}曜日が最も活発です
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* カスタム習慣モーダル */}
        <CustomHabitModal
          isOpen={showCustomHabitModal}
          onClose={() => {
            setShowCustomHabitModal(false);
            setEditingCustomHabit(null);
          }}
          onSave={handleSaveCustomHabit}
          editingHabit={editingCustomHabit}
          loading={customHabitLoading}
        />

        {/* 設定モーダル */}
        {showSettings && (
          <div
            className="fixed inset-0 z-40 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setShowSettings(false)}
          >
            <div
              className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 max-h-[85vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-bold">設定</h2>
                <button
                  onClick={() => setShowSettings(false)}
                  className="text-gray-400 hover:text-gray-600 text-xl leading-none"
                >
                  ×
                </button>
              </div>

              {/* リマインダー設定 */}
              <section className="mb-6">
                <h3 className="text-sm font-semibold text-gray-700 mb-2 flex items-center gap-2">
                  {reminderEnabled ? <Bell size={16} /> : <BellOff size={16} />}
                  リマインダー
                </h3>
                <p className="text-xs text-gray-500 mb-3">
                  指定した時間に通知でアプリを開くきっかけを作ります(アプリを開いている間のみ動作)
                </p>

                {notificationPermission === 'denied' && (
                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-xs text-yellow-800 mb-3">
                    通知がブラウザ設定でブロックされています。ブラウザの権限設定から許可してください。
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 bg-gray-50 rounded-lg p-3">
                  <span className="text-sm">通知を有効化</span>
                  <button
                    onClick={toggleReminder}
                    disabled={notificationPermission === 'denied'}
                    className={`relative w-11 h-6 rounded-full transition-colors disabled:opacity-50 ${
                      reminderEnabled ? 'bg-blue-500' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${
                        reminderEnabled ? 'translate-x-5' : ''
                      }`}
                    />
                  </button>
                </div>

                <div className="flex items-center justify-between gap-3 mt-2 bg-gray-50 rounded-lg p-3">
                  <span className="text-sm">通知時刻</span>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="border border-gray-300 rounded-lg px-2 py-1 text-sm"
                  />
                </div>
              </section>

              {/* 無効化された習慣の再有効化 */}
              {(preferences?.disabledDefaultHabits || []).length > 0 && (
                <section className="mb-6">
                  <h3 className="text-sm font-semibold text-gray-700 mb-2">
                    無効化された習慣
                  </h3>
                  <div className="space-y-2">
                    {(preferences?.disabledDefaultHabits || []).map((key) => {
                      const h = habitTypes[key];
                      if (!h) return null;
                      return (
                        <div key={key} className="flex items-center justify-between bg-gray-50 rounded-lg p-2">
                          <span className="text-sm">
                            {h.icon} {h.name}
                          </span>
                          <button
                            onClick={() => enableDefaultHabit(key)}
                            className="text-xs px-2 py-1 bg-blue-500 text-white rounded-lg hover:bg-blue-600"
                          >
                            再有効化
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              <button
                onClick={() => setShowSettings(false)}
                className="w-full bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium py-2.5 rounded-lg"
              >
                閉じる
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default HealthAssetTracker;