import { CloudflareEnv, ApiResponse, PaginatedResponse } from '@shared/database-types';
import { DatabaseService } from '../services/database';
import { 
  validationErrorResponse,
  successResponse,
  errorResponse
} from '../utils/auth';
import { getPersonalUserId } from '../utils/personal-user';

export async function handleAPI(request: Request, env: CloudflareEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  const db = new DatabaseService(env.DB);
  const userId = getPersonalUserId();

  try {
    // ========== CATEGORIAS ==========
    if (path === '/api/categories') {
      if (method === 'GET') {
        const categories = await db.getCategories(userId);
        return successResponse(categories);
      }

      if (method === 'POST') {
        const body = await request.json();
        if (!body.name || !body.type) {
          return validationErrorResponse('Nome e tipo são obrigatórios');
        }

        const category = await db.createCategory(userId, body);
        return successResponse(category, 'Categoria criada com sucesso');
      }
    }

    if (path.startsWith('/api/categories/') && method === 'DELETE') {
      const categoryId = path.split('/')[3];
      const deleted = await db.deleteCategory(userId, categoryId);
      
      if (!deleted) {
        return errorResponse('Categoria não encontrada ou não pode ser deletada', 404);
      }

      return successResponse(null, 'Categoria deletada com sucesso');
    }

    // ========== TRANSAÇÕES ==========
    if (path === '/api/transactions') {
      if (method === 'GET') {
        const filters = {
          start_date: url.searchParams.get('start_date') || undefined,
          end_date: url.searchParams.get('end_date') || undefined,
          type: url.searchParams.get('type') as any || undefined,
          category_id: url.searchParams.get('category_id') || undefined,
          source: url.searchParams.get('source') as any || undefined,
          min_amount: url.searchParams.get('min_amount') ? parseFloat(url.searchParams.get('min_amount')!) : undefined,
          max_amount: url.searchParams.get('max_amount') ? parseFloat(url.searchParams.get('max_amount')!) : undefined,
          search: url.searchParams.get('search') || undefined,
          page: url.searchParams.get('page') ? parseInt(url.searchParams.get('page')!) : 1,
          limit: url.searchParams.get('limit') ? parseInt(url.searchParams.get('limit')!) : 50
        };

        const { transactions, total } = await db.getTransactions(userId, filters);
        
        const response: PaginatedResponse<any> = {
          success: true,
          data: transactions,
          pagination: {
            page: filters.page!,
            limit: filters.limit!,
            total,
            pages: Math.ceil(total / filters.limit!)
          }
        };

        return new Response(JSON.stringify(response), {
          headers: { 'Content-Type': 'application/json' }
        });
      }

      if (method === 'POST') {
        const body = await request.json();
        
        if (!body.type || !body.category_id || !body.description || body.amount === undefined || !body.date) {
          return validationErrorResponse('Campos obrigatórios: type, category_id, description, amount, date');
        }

        const transactionData = {
          type: body.type,
          category_id: body.category_id,
          description: body.description,
          amount: parseFloat(body.amount),
          date: body.date,
          source: body.source || 'manual',
          source_details: body.source_details ? JSON.stringify(body.source_details) : undefined,
          tags: body.tags ? JSON.stringify(body.tags) : undefined
        };

        const transaction = await db.createTransaction(userId, transactionData);
        return successResponse(transaction, 'Transação criada com sucesso');
      }
    }

    if (path.startsWith('/api/transactions/')) {
      const transactionId = path.split('/')[3];

      if (method === 'PUT') {
        const body = await request.json();
        
        const updates: any = {};
        if (body.type) updates.type = body.type;
        if (body.category_id) updates.category_id = body.category_id;
        if (body.description) updates.description = body.description;
        if (body.amount) updates.amount = parseFloat(body.amount);
        if (body.date) updates.date = body.date;
        if (body.source) updates.source = body.source;
        if (body.source_details) updates.source_details = JSON.stringify(body.source_details);
        if (body.tags) updates.tags = JSON.stringify(body.tags);

        const updated = await db.updateTransaction(userId, transactionId, updates);
        
        if (!updated) {
          return errorResponse('Transação não encontrada', 404);
        }

        return successResponse(null, 'Transação atualizada com sucesso');
      }

      if (method === 'DELETE') {
        const deleted = await db.deleteTransaction(userId, transactionId);
        
        if (!deleted) {
          return errorResponse('Transação não encontrada', 404);
        }

        return successResponse(null, 'Transação deletada com sucesso');
      }
    }

    // ========== INVESTIMENTOS ==========
    if (path === '/api/investments') {
      if (method === 'GET') {
        const filters = {
          type: url.searchParams.get('type') || undefined,
          broker: url.searchParams.get('broker') || undefined
        };

        const investments = await db.getInvestments(userId, filters);
        return successResponse(investments);
      }

      if (method === 'POST') {
        const body = await request.json();
        
        if (!body.name || !body.type || !body.purchase_date || body.purchase_price === undefined || body.quantity === undefined) {
          return validationErrorResponse('Campos obrigatórios: name, type, purchase_date, purchase_price, quantity');
        }

        const investmentData = {
          name: body.name,
          type: body.type,
          purchase_date: body.purchase_date,
          purchase_price: parseFloat(body.purchase_price),
          quantity: parseFloat(body.quantity),
          current_price: body.current_price ? parseFloat(body.current_price) : undefined,
          broker: body.broker || undefined,
          notes: body.notes || undefined
        };

        const investment = await db.createInvestment(userId, investmentData);
        return successResponse(investment, 'Investimento criado com sucesso');
      }
    }

    if (path.startsWith('/api/investments/')) {
      const investmentId = path.split('/')[3];

      if (method === 'PUT') {
        const body = await request.json();
        
        const updates: any = {};
        if (body.name) updates.name = body.name;
        if (body.type) updates.type = body.type;
        if (body.purchase_date) updates.purchase_date = body.purchase_date;
        if (body.purchase_price) updates.purchase_price = parseFloat(body.purchase_price);
        if (body.quantity) updates.quantity = parseFloat(body.quantity);
        if (body.current_price !== undefined) updates.current_price = body.current_price ? parseFloat(body.current_price) : null;
        if (body.broker !== undefined) updates.broker = body.broker;
        if (body.notes !== undefined) updates.notes = body.notes;

        const updated = await db.updateInvestment(userId, investmentId, updates);
        
        if (!updated) {
          return errorResponse('Investimento não encontrado', 404);
        }

        return successResponse(null, 'Investimento atualizado com sucesso');
      }

      if (method === 'DELETE') {
        const deleted = await db.deleteInvestment(userId, investmentId);
        
        if (!deleted) {
          return errorResponse('Investimento não encontrado', 404);
        }

        return successResponse(null, 'Investimento deletado com sucesso');
      }
    }

    // ========== OBJETIVOS ==========
    if (path === '/api/goals') {
      if (method === 'GET') {
        const filters = {
          status: url.searchParams.get('status') as any || undefined
        };

        const goals = await db.getGoals(userId, filters);
        return successResponse(goals);
      }

      if (method === 'POST') {
        const body = await request.json();
        
        if (!body.title || body.target_amount === undefined) {
          return validationErrorResponse('Campos obrigatórios: title, target_amount');
        }

        const goalData = {
          title: body.title,
          target_amount: parseFloat(body.target_amount),
          target_date: body.target_date || undefined,
          image_url: body.image_url || undefined,
          description: body.description || undefined,
          status: body.status || 'active'
        };

        const goal = await db.createGoal(userId, goalData);
        return successResponse(goal, 'Objetivo criado com sucesso');
      }
    }

    if (path.startsWith('/api/goals/')) {
      const goalId = path.split('/')[3];

      if (method === 'PUT') {
        const body = await request.json();
        
        const updates: any = {};
        if (body.title) updates.title = body.title;
        if (body.target_amount) updates.target_amount = parseFloat(body.target_amount);
        if (body.current_amount !== undefined) updates.current_amount = parseFloat(body.current_amount);
        if (body.target_date !== undefined) updates.target_date = body.target_date;
        if (body.description !== undefined) updates.description = body.description;
        if (body.image_url !== undefined) updates.image_url = body.image_url;
        if (body.status) updates.status = body.status;

        const updated = await db.updateGoal(userId, goalId, updates);
        
        if (!updated) {
          return errorResponse('Objetivo não encontrado', 404);
        }

        return successResponse(null, 'Objetivo atualizado com sucesso');
      }

      if (method === 'DELETE') {
        const deleted = await db.deleteGoal(userId, goalId);
        
        if (!deleted) {
          return errorResponse('Objetivo não encontrado', 404);
        }

        return successResponse(null, 'Objetivo deletado com sucesso');
      }
    }

    // ========== DIVISÃO FINANCEIRA ==========
    if (path === '/api/budget/divisions') {
      if (method === 'GET') {
        const divisions = await db.getBudgetDivisions(userId);
        return successResponse(divisions);
      }

      if (method === 'POST') {
        const body = await request.json();
        
        if (!body.name || body.percentage === undefined) {
          return validationErrorResponse('Campos obrigatórios: name, percentage');
        }

        const divisionData = {
          name: body.name,
          percentage: parseFloat(body.percentage),
          color: body.color || undefined,
          description: body.description || undefined,
          sort_order: body.sort_order || 0
        };

        const division = await db.createBudgetDivision(userId, divisionData);
        return successResponse(division, 'Divisão criada com sucesso');
      }
    }

    if (path.startsWith('/api/budget/divisions/')) {
      const divisionId = path.split('/')[4];

      if (method === 'PUT') {
        const body = await request.json();
        
        const updates: any = {};
        if (body.name) updates.name = body.name;
        if (body.percentage !== undefined) updates.percentage = parseFloat(body.percentage);
        if (body.color !== undefined) updates.color = body.color;
        if (body.description !== undefined) updates.description = body.description;
        if (body.sort_order !== undefined) updates.sort_order = body.sort_order;

        const updated = await db.updateBudgetDivision(userId, divisionId, updates);
        
        if (!updated) {
          return errorResponse('Divisão não encontrada', 404);
        }

        return successResponse(null, 'Divisão atualizada com sucesso');
      }

      if (method === 'DELETE') {
        const deleted = await db.deleteBudgetDivision(userId, divisionId);
        
        if (!deleted) {
          return errorResponse('Divisão não encontrada', 404);
        }

        return successResponse(null, 'Divisão deletada com sucesso');
      }
    }

    // ========== CATEGORIAS DE ORÇAMENTO ==========
    if (path === '/api/budget/categories') {
      if (method === 'GET') {
        const divisionId = url.searchParams.get('division_id') || undefined;
        const categories = await db.getBudgetCategories(userId, divisionId);
        return successResponse(categories);
      }

      if (method === 'POST') {
        const body = await request.json();

        if (!body.division_id || !body.name || body.allocated_amount === undefined) {
          return validationErrorResponse('Campos obrigatórios: division_id, name, allocated_amount');
        }

        const categoryData = {
          division_id: body.division_id,
          name: body.name,
          allocated_amount: parseFloat(body.allocated_amount),
          percentage: body.percentage ? parseFloat(body.percentage) : 0,
          icon: body.icon || undefined,
          color: body.color || undefined
        };

        const category = await db.createBudgetCategory(userId, categoryData);
        return successResponse(category, 'Categoria de orçamento criada com sucesso');
      }
    }

    if (path.startsWith('/api/budget/categories/')) {
      const categoryId = path.split('/')[4];

      if (method === 'PUT') {
        const body = await request.json();
        
        const updates: any = {};
        if (body.name) updates.name = body.name;
        if (body.allocated_amount !== undefined) updates.allocated_amount = parseFloat(body.allocated_amount);
        if (body.spent_amount !== undefined) updates.spent_amount = parseFloat(body.spent_amount);
        if (body.icon !== undefined) updates.icon = body.icon;
        if (body.color !== undefined) updates.color = body.color;

        const updated = await db.updateBudgetCategory(userId, categoryId, updates);
        
        if (!updated) {
          return errorResponse('Categoria de orçamento não encontrada', 404);
        }

        return successResponse(null, 'Categoria de orçamento atualizada com sucesso');
      }

      if (method === 'DELETE') {
        const deleted = await db.deleteBudgetCategory(userId, categoryId);
        
        if (!deleted) {
          return errorResponse('Categoria de orçamento não encontrada', 404);
        }

        return successResponse(null, 'Categoria de orçamento deletada com sucesso');
      }
    }

    // ========== AGENDA DE GASTOS ==========
    if (path === '/api/expense-schedules') {
      if (method === 'GET') {
        const schedules = await db.getExpenseSchedules(userId);
        return successResponse(schedules);
      }

      if (method === 'POST') {
        const body = await request.json();

        if (!body.title || body.amount === undefined || !body.next_due_date) {
          return validationErrorResponse('Campos obrigatórios: title, amount, next_due_date');
        }

        await db.ensureUserExists(userId);

        const schedule = await db.createExpenseSchedule(userId, {
          title: body.title,
          amount: parseFloat(body.amount),
          category_id: body.category_id || undefined,
          type: body.type || 'despesa',
          frequency: body.frequency || 'none',
          next_due_date: body.next_due_date,
          description: body.description || undefined,
          is_active: body.is_active !== undefined ? body.is_active : true
        } as any);

        const categories = await db.getCategories(userId);
        let categoryId = body.category_id || categories.find((category: any) => category.type === (body.type || 'despesa'))?.id;

        if (!categoryId) {
          const fallbackCategory = await db.createCategory(userId, {
            name: body.title,
            icon: body.type === 'receita' ? '💰' : '🧾',
            color: body.type === 'receita' ? '#10B981' : '#EF4444',
            type: body.type || 'despesa',
            is_default: false
          } as any);
          categoryId = fallbackCategory.id;
        }

        if (categoryId) {
          await db.createTransaction(userId, {
            type: body.type || 'despesa',
            category_id: categoryId,
            description: body.title,
            amount: parseFloat(body.amount),
            date: body.next_due_date,
            source: 'manual',
            source_details: JSON.stringify({ created_from: 'expense_schedule', schedule_id: schedule.id }),
            tags: JSON.stringify(['agenda'])
          } as any);
        }

        return successResponse(schedule, 'Agenda criada com sucesso');
      }
    }

    if (path.startsWith('/api/expense-schedules/')) {
      const scheduleId = path.split('/')[3];

      if (method === 'PUT') {
        const body = await request.json();
        const updates: any = {};

        if (body.title !== undefined) updates.title = body.title;
        if (body.amount !== undefined) updates.amount = parseFloat(body.amount);
        if (body.category_id !== undefined) updates.category_id = body.category_id || null;
        if (body.type !== undefined) updates.type = body.type;
        if (body.frequency !== undefined) updates.frequency = body.frequency;
        if (body.next_due_date !== undefined) updates.next_due_date = body.next_due_date;
        if (body.description !== undefined) updates.description = body.description;
        if (body.is_active !== undefined) updates.is_active = body.is_active;

        const updated = await db.updateExpenseSchedule(userId, scheduleId, updates);
        if (!updated) {
          return errorResponse('Agenda não encontrada', 404);
        }

        return successResponse(null, 'Agenda atualizada com sucesso');
      }

      if (method === 'DELETE') {
        const deleted = await db.deleteExpenseSchedule(userId, scheduleId);
        if (!deleted) {
          return errorResponse('Agenda não encontrada', 404);
        }

        return successResponse(null, 'Agenda deletada com sucesso');
      }
    }

    return errorResponse('Rota não encontrada', 404);

  } catch (error) {
    console.error('Erro na API:', error);
    return new Response(JSON.stringify({
      success: false,
      error: 'Erro interno do servidor',
      message: error instanceof Error ? error.message : 'Erro desconhecido',
      stack: error instanceof Error ? error.stack : undefined
    }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
