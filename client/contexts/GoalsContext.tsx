import React, { createContext, useContext, useReducer, useCallback, useEffect } from 'react';
import { Goal, GoalWithStatus, GoalSummary, calculateGoalStatus } from '@shared/goal-types';
import { apiService } from '../services/apiService';
import { useAuth } from './AuthContext';
import type { CreateGoalRequest, UpdateGoalRequest } from '@shared/database-types';

interface GoalsState {
  goals: Goal[];
  summary: GoalSummary;
}

interface GoalsContextType extends GoalsState {
  addGoal: (goal: Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>) => void;
  updateGoal: (goal: Goal) => void;
  deleteGoal: (id: string) => void;
  updateGoalAmount: (id: string, newAmount: number) => void;
  getGoalById: (id: string) => Goal | undefined;
  getGoalsWithStatus: () => GoalWithStatus[];
  getGoalsByCategory: () => Record<string, GoalWithStatus[]>;
}

type GoalsAction =
  | { type: 'ADD_GOAL'; payload: Goal }
  | { type: 'UPDATE_GOAL'; payload: Goal }
  | { type: 'DELETE_GOAL'; payload: string }
  | { type: 'LOAD_GOALS'; payload: Goal[] };

const STORAGE_KEY = 'capital_goals';

function saveDemoData(goals: Goal[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(goals));
  } catch (error) {
    console.error('Erro ao salvar objetivos:', error);
  }
}

function calculateSummary(goals: Goal[]): GoalSummary {
  const goalsWithStatus = goals.map(calculateGoalStatus);
  
  const totalGoals = goals.length;
  const completedGoals = goalsWithStatus.filter(g => g.status === 'concluido').length;
  const inProgressGoals = goalsWithStatus.filter(g => g.status === 'em_andamento').length;
  const overdueGoals = goalsWithStatus.filter(g => g.status === 'atrasado').length;
  
  const totalTargetAmount = goals.reduce((sum, goal) => sum + goal.targetAmount, 0);
  const totalCurrentAmount = goals.reduce((sum, goal) => sum + goal.currentAmount, 0);
  
  const averageProgress = totalGoals > 0 
    ? goalsWithStatus.reduce((sum, goal) => sum + goal.progressPercent, 0) / totalGoals 
    : 0;
  
  return {
    totalGoals,
    completedGoals,
    inProgressGoals,
    overdueGoals,
    totalTargetAmount,
    totalCurrentAmount,
    averageProgress
  };
}

function goalsReducer(state: GoalsState, action: GoalsAction): GoalsState {
  let newGoals: Goal[];
  
  switch (action.type) {
    case 'ADD_GOAL':
      newGoals = [...state.goals, action.payload];
      break;

    case 'UPDATE_GOAL':
      newGoals = state.goals.map(goal =>
        goal.id === action.payload.id ? action.payload : goal
      );
      break;

    case 'DELETE_GOAL':
      newGoals = state.goals.filter(goal => goal.id !== action.payload);
      break;

    case 'LOAD_GOALS':
      return {
        goals: action.payload,
        summary: calculateSummary(action.payload)
      };

    default:
      return state;
  }

  // Salvar em localStorage
  saveDemoData(newGoals);
  
  return {
    goals: newGoals,
    summary: calculateSummary(newGoals)
  };
}

const initialState: GoalsState = {
  goals: [],
  summary: {
    totalGoals: 0,
    completedGoals: 0,
    inProgressGoals: 0,
    overdueGoals: 0,
    totalTargetAmount: 0,
    totalCurrentAmount: 0,
    averageProgress: 0
  }
};

const GoalsContext = createContext<GoalsContextType | undefined>(undefined);

export function GoalsProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(goalsReducer, initialState);

  // Carregar objetivos da API quando autenticado; fallback para localStorage em demo mode
  const { isAuthenticated, isDemoMode } = useAuth();
  useEffect(() => {
    const load = async () => {
      try {
        if (isAuthenticated) {
          const apiGoals = await apiService.getGoals();
          if (Array.isArray(apiGoals)) {
            const mapped: Goal[] = apiGoals.map((g: any) => ({
              id: g.id,
              name: g.title,
              category: 'outros',
              targetAmount: Number(g.target_amount) || 0,
              currentAmount: Number(g.current_amount) || 0,
              deadline: g.target_date || new Date().toISOString(),
              description: g.description || undefined,
              imageUrl: g.image_url || undefined,
              createdAt: g.created_at,
              updatedAt: g.updated_at
            }));
            let localGoals: Goal[] = [];
            try { localGoals = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); } catch {}
            const goalMap = new Map(localGoals.map(g=>[g.id,g]));
            mapped.forEach(g=>{ const local=goalMap.get(g.id); if(!local || new Date(g.updatedAt)>=new Date(local.updatedAt)) goalMap.set(g.id,{...g,category:local?.category||g.category}); });
            const merged = Array.from(goalMap.values());
            dispatch({ type: 'LOAD_GOALS', payload: merged });
            saveDemoData(merged);
            return;
          }
        }
      } catch (e) {
        console.warn('Falha ao carregar objetivos da API, usando localStorage:', e);
      }
      try {
        const goalsStr = localStorage.getItem(STORAGE_KEY);
        if (goalsStr) {
          const goals = JSON.parse(goalsStr) as Goal[];
          if (Array.isArray(goals)) {
            dispatch({ type: 'LOAD_GOALS', payload: goals });
          }
        }
      } catch (error) {
        console.error('Erro ao carregar objetivos do localStorage:', error);
      }
    };
    load();
  }, [isAuthenticated, isDemoMode]);



  const addGoal = useCallback((goalData: Omit<Goal, 'id' | 'createdAt' | 'updatedAt'>) => {
    console.log('addGoal called with:', goalData);

    (async () => {
      try {
        const goalPayload = {
          title: goalData.name,
          target_amount: goalData.targetAmount,
          current_amount: 0,
          target_date: goalData.deadline,
          description: goalData.description,
          image_url: goalData.imageUrl,
        };
        console.log('Sending to API:', goalPayload);

        const created = await apiService.createGoal(goalPayload);

        console.log('Goal created from API:', created);

        const goal: Goal = {
          id: created.id,
          name: created.title || goalData.name,
          category: goalData.category,
          targetAmount: Number(created.target_amount) || goalData.targetAmount,
          currentAmount: Number(created.current_amount) || 0,
          deadline: created.target_date || goalData.deadline,
          description: created.description || goalData.description,
          imageUrl: created.image_url || goalData.imageUrl,
          createdAt: created.created_at,
          updatedAt: created.updated_at
        };

        console.log('Dispatching goal to state:', goal);
        dispatch({ type: 'ADD_GOAL', payload: goal });
      } catch (e) {
        console.error('Failed to create goal in API:', e);
        console.log('Falling back to localStorage');

        const local: Goal = {
          ...goalData,
          id: crypto.randomUUID(),
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        dispatch({ type: 'ADD_GOAL', payload: local });
      }
    })();
  }, []);

  const updateGoal = useCallback((goal: Goal) => {
    (async () => {
      try {
        await apiService.updateGoal({
          id: goal.id,
          title: goal.name,
          target_amount: goal.targetAmount,
          current_amount: goal.currentAmount,
          target_date: goal.deadline,
          description: goal.description,
          image_url: goal.imageUrl
        });
      } catch (e) {
        console.warn('Falha ao atualizar objetivo na API, atualizando localmente:', e);
      }
      const updatedGoal = {
        ...goal,
        updatedAt: new Date().toISOString()
      };
      dispatch({ type: 'UPDATE_GOAL', payload: updatedGoal });
    })();
  }, []);

  const deleteGoal = useCallback((id: string) => {
    (async () => {
      try {
        await apiService.deleteGoal(id);
      } catch (e) {
        console.warn('Falha ao deletar objetivo na API, removendo localmente:', e);
      }
      dispatch({ type: 'DELETE_GOAL', payload: id });
    })();
  }, []);

  const updateGoalAmount = useCallback((id: string, newAmount: number) => {
    const goal = state.goals.find(g => g.id === id);
    if (goal) {
      updateGoal({
        ...goal,
        currentAmount: newAmount
      });
    }
  }, [state.goals, updateGoal]);

  const getGoalById = useCallback((id: string) => {
    return state.goals.find(goal => goal.id === id);
  }, [state.goals]);

  const getGoalsWithStatus = useCallback(() => {
    return state.goals.map(calculateGoalStatus);
  }, [state.goals]);

  const getGoalsByCategory = useCallback(() => {
    const goalsWithStatus = getGoalsWithStatus();
    return goalsWithStatus.reduce((acc, goal) => {
      if (!acc[goal.category]) {
        acc[goal.category] = [];
      }
      acc[goal.category].push(goal);
      return acc;
    }, {} as Record<string, GoalWithStatus[]>);
  }, [getGoalsWithStatus]);

  const value: GoalsContextType = {
    ...state,
    addGoal,
    updateGoal,
    deleteGoal,
    updateGoalAmount,
    getGoalById,
    getGoalsWithStatus,
    getGoalsByCategory
  };

  return (
    <GoalsContext.Provider value={value}>
      {children}
    </GoalsContext.Provider>
  );
}

export function useGoals() {
  const context = useContext(GoalsContext);
  if (!context) {
    throw new Error('useGoals deve ser usado dentro de GoalsProvider');
  }
  return context;
}
