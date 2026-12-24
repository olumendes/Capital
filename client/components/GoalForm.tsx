import { useState } from 'react';
import { useGoals } from '../contexts/GoalsContext';
import { GOAL_CATEGORIES, GoalCategory, getGoalCategory } from '@shared/goal-types';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Textarea } from './ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from './ui/dialog';
import { Target, PlusCircle } from 'lucide-react';
import { useToast } from '../hooks/use-toast';
import { useEffect, useMemo } from 'react';
import Icon from './ui/Icon';

interface GoalFormProps {
  children?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  editGoal?: any; // Goal to edit, if any
}

export default function GoalForm({ children, open, onOpenChange, editGoal }: GoalFormProps) {
  const { addGoal, updateGoal } = useGoals();
  const { toast } = useToast();
  
  const [formData, setFormData] = useState({
    name: editGoal?.name || '',
    category: editGoal?.category || '' as GoalCategory | '',
    targetAmount: editGoal?.targetAmount?.toString() || '',
    currentAmount: editGoal?.currentAmount?.toString() || '',
    deadline: editGoal?.deadline ? editGoal.deadline.split('T')[0] : '',
    description: editGoal?.description || '',
    imageUrl: editGoal?.imageUrl || ''
  });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setFormData({
      name: editGoal?.name || '',
      category: editGoal?.category || '' as GoalCategory | '',
      targetAmount: editGoal?.targetAmount?.toString() || '',
      currentAmount: editGoal?.currentAmount?.toString() || '',
      deadline: editGoal?.deadline ? editGoal.deadline.split('T')[0] : '',
      description: editGoal?.description || '',
      imageUrl: editGoal?.imageUrl || ''
    });
    setImageFile(null);
  }, [editGoal]);

  const imagePreviewUrl = useMemo(() => {
    if (imageFile) {
      return URL.createObjectURL(imageFile);
    }
    return editGoal?.imageUrl || '';
  }, [imageFile, editGoal]);

  useEffect(() => {
    return () => {
      if (imagePreviewUrl && imageFile) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl, imageFile]);

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result;
        if (typeof result === 'string') {
          const base64 = result.split(',')[1] ?? '';
          resolve(base64);
        } else {
          reject(new Error('Falha ao ler o arquivo como base64'));        }
      };
      reader.onerror = () => reject(new Error('Erro ao ler o arquivo'));
      reader.readAsDataURL(file);
    });
  };

  const uploadImageDirect = async (base64Image: string): Promise<string | null> => {
    const apiKey = import.meta.env.VITE_IMGBB_API_KEY || '';
    if (!apiKey) {
      return null;
    }

    const body = new URLSearchParams();
    body.append('key', apiKey);
    body.append('image', base64Image);

    const response = await fetch('https://api.imgbb.com/1/upload', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const result = await response.json().catch(() => ({}));
    if (response.ok && result?.data?.url) {
      return result.data.url as string;
    }

    console.error('Erro no fallback ImgBB:', result);
    return null;
  };

  const uploadImage = async (file: File): Promise<string | null> => {
    try {
      const base64Image = await fileToBase64(file);
      const response = await fetch('/api/upload-image', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ image: base64Image }),
      });

      const result = await response.json().catch(() => ({}));

      if (response.ok && result?.url) {
        return result.url as string;
      }

      if ([404, 405, 500, 502, 503].includes(response.status)) {
        const fallbackUrl = await uploadImageDirect(base64Image);
        if (fallbackUrl) {
          return fallbackUrl;
        }
      }

      console.error('Erro ao carregar imagem:', result);
      return null;
    } catch (error) {
      console.error('Erro ao fazer upload de imagem:', error);
      try {
        const base64Image = await fileToBase64(file);
        return await uploadImageDirect(base64Image);
      } catch (fallbackError) {
        console.error('Erro no fallback de upload:', fallbackError);
        return null;
      }
    }
  };
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name || !formData.category || !formData.targetAmount || !formData.deadline) {
      toast({
        title: "Campos obrigatórios",
        description: "Preencha todos os campos obrigatórios",
        variant: "destructive"
      });
      return;
    }

    const targetAmount = parseFloat(formData.targetAmount.replace(',', '.'));
    const currentAmount = parseFloat(formData.currentAmount.replace(',', '.')) || 0;

    if (isNaN(targetAmount) || targetAmount <= 0) {
      toast({
        title: "Valor inválido",
        description: "O valor do objetivo deve ser um número positivo",
        variant: "destructive"
      });
      return;
    }

    if (currentAmount < 0) {
      toast({
        title: "Valor inválido",
        description: "O valor atual não pode ser negativo",
        variant: "destructive"
      });
      return;
    }

    const deadlineDate = new Date(formData.deadline);
    if (deadlineDate < new Date()) {
      toast({
        title: "Data inválida",
        description: "A data limite deve ser no futuro",
        variant: "destructive"
      });
      return;
    }

    const goalData = {
      name: formData.name,
      category: formData.category,
      targetAmount,
      currentAmount,
      deadline: deadlineDate.toISOString(),
      description: formData.description,
      imageUrl: formData.imageUrl || editGoal?.imageUrl
    };

    if (imageFile) {
      setIsSubmitting(true);
      const uploadedUrl = await uploadImage(imageFile);
      setIsSubmitting(false);
      if (!uploadedUrl) {
        toast({
          title: 'Falha no upload',
          description: 'Não foi possível enviar a imagem. Tente novamente.',
          variant: 'destructive'
        });
        return;
      }
      goalData.imageUrl = uploadedUrl;
    }

    if (editGoal) {
      updateGoal({
        ...editGoal,
        ...goalData
      });
      toast({
        title: "Objetivo atualizado",
        description: "Objetivo atualizado com sucesso!"
      });
    } else {
      console.log('Adicionando objetivo:', goalData);
      addGoal(goalData);
      toast({
        title: "Objetivo criado",
        description: "Objetivo criado com sucesso!"
      });
    }

    // Reset form
    setFormData({
      name: '',
      category: '',
      targetAmount: '',
      currentAmount: '',
      deadline: '',
      description: '',
      imageUrl: ''
    });

    onOpenChange?.(false);
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    onOpenChange?.(nextOpen);
  };

  const selectedCategory = formData.category ? getGoalCategory(formData.category) : null;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {children ? (
        <DialogTrigger asChild>
          {children}
        </DialogTrigger>
      ) : null}
      <DialogContent
        className="max-w-md max-h-[90vh] overflow-y-auto mx-4 w-[calc(100vw-2rem)] sm:w-full"
        onCloseAutoFocus={(event) => event.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Target className="h-5 w-5" />
            {editGoal ? 'Editar Objetivo' : 'Novo Objetivo'}
          </DialogTitle>
          <DialogDescription>
            {editGoal ? 'Atualize as informações do seu objetivo' : 'Defina um novo objetivo financeiro para alcançar'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Nome do Objetivo */}
          <div className="space-y-2">
            <Label htmlFor="name">Nome do Objetivo *</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              placeholder="Ex: Viagem para Europa, Carro novo..."
            />
          </div>

          {/* Categoria */}
          <div className="space-y-2">
            <Label htmlFor="category">Categoria *</Label>
            <Select value={formData.category} onValueChange={(value) => setFormData(prev => ({ ...prev, category: value as GoalCategory }))}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione uma categoria" />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {GOAL_CATEGORIES.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    <div className="flex items-center gap-2">
                      <Icon name={category.icon} size={18} />
                      <div>
                        <p className="font-medium">{category.name}</p>
                        <p className="text-xs text-muted-foreground">{category.description}</p>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Valor Total Necessário */}
          <div className="space-y-2">
            <Label htmlFor="targetAmount">Valor Total Necessário * (R$)</Label>
            <Input
              id="targetAmount"
              type="number"
              step="any"
              min="0"
              value={formData.targetAmount}
              onChange={(e) => setFormData(prev => ({ ...prev, targetAmount: e.target.value }))}
              placeholder="Ex: 10000,00"
            />
          </div>

          {/* Valor Atual Guardado */}
          <div className="space-y-2">
            <Label htmlFor="currentAmount">Valor Atual Guardado (R$)</Label>
            <Input
              id="currentAmount"
              type="number"
              step="any"
              min="0"
              value={formData.currentAmount}
              onChange={(e) => setFormData(prev => ({ ...prev, currentAmount: e.target.value }))}
              placeholder="Ex: 2500,00"
            />
          </div>

          {/* Data Limite */}
          <div className="space-y-2">
            <Label htmlFor="deadline">Data Limite *</Label>
            <Input
              id="deadline"
              type="date"
              value={formData.deadline}
              onChange={(e) => setFormData(prev => ({ ...prev, deadline: e.target.value }))}
            />
          </div>

          {/* Descrição (opcional) */}
          <div className="space-y-2">
            <Label htmlFor="description">Descrição (opcional)</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              placeholder="Descreva mais detalhes sobre seu objetivo..."
              rows={3}
            />
          </div>

          {/* Imagem do objetivo */}
          <div className="space-y-2">
            <Label htmlFor="image">Foto do Objetivo (opcional)</Label>
            <Input
              id="image"
              type="file"
              accept="image/*"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setImageFile(file);
              }}
            />
            {imagePreviewUrl && (
              <div className="rounded-lg overflow-hidden border border-slate-200 mt-2">
                <img src={imagePreviewUrl} alt="Preview do objetivo" className="w-full h-44 object-cover" />
              </div>
            )}
          </div>

          {/* Informações da categoria selecionada */}
          {selectedCategory && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 rounded-lg p-3">
              <h4 className="font-medium text-blue-900 dark:text-blue-100 mb-1">
                <span className="inline-flex items-center gap-1.5"><Icon name={selectedCategory.icon} size={16} /> {selectedCategory.name}</span>
              </h4>
              <p className="text-sm text-blue-700 dark:text-blue-300">{selectedCategory.description}</p>
              
              {/* Preview do progresso */}
              {formData.targetAmount && formData.currentAmount && (
                <div className="mt-2">
                  <p className="text-xs text-blue-600 mb-1">Preview do progresso:</p>
                  <div className="w-full bg-blue-200 rounded-full h-2">
                    <div 
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{ 
                        width: `${Math.min(100, (parseFloat(formData.currentAmount.replace(',', '.')) / parseFloat(formData.targetAmount.replace(',', '.'))) * 100)}%` 
                      }}
                    />
                  </div>
                  <p className="text-xs text-blue-600 mt-1">
                    {((parseFloat(formData.currentAmount.replace(',', '.')) || 0) / (parseFloat(formData.targetAmount.replace(',', '.')) || 1) * 100).toFixed(1)}% concluído
                  </p>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="w-full sm:w-auto"
            >
              Cancelar
            </Button>
            <Button type="submit" className="w-full sm:w-auto" disabled={isSubmitting}>
              <PlusCircle className="h-4 w-4 mr-2" />
              {isSubmitting ? 'Enviando...' : editGoal ? 'Atualizar Objetivo' : 'Criar Objetivo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
