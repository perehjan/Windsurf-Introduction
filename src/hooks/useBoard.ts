
import { useState, useEffect } from "react";
import { Board, Column, Task } from "../types/kanban";
import { 
  fetchBoard, 
  createColumn, 
  updateColumn, 
  deleteColumn, 
  createTask, 
  updateTask, 
  deleteTask, 
  updateTaskPosition,
  updateColumnOrder
} from "../api/kanbanApi";
import { toast } from "sonner";

export const useBoard = () => {
  const [board, setBoard] = useState<Board>({ columns: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load initial board data
  useEffect(() => {
    const loadBoard = async () => {
      try {
        setIsLoading(true);
        const data = await fetchBoard();
        setBoard(data);
        setError(null);
      } catch (err) {
        console.warn("Failed to load board data from Supabase, falling back to mock data");
        // Dynamic import to avoid circular dependencies if any
        const { initialBoard } = await import("../utils/mockData");
        setBoard(initialBoard);
        toast.warning("Using mock data (backend connection failed)");
        // Clear error so the board renders
        setError(null);
      } finally {
        setIsLoading(false);
      }
    };

    loadBoard();
  }, []);

  // Add a new column
  const addColumn = async (title: string) => {
    const newOrder = board.columns.length;
    let newColumn: Column;

    try {
      newColumn = await createColumn(title, newOrder);
    } catch (err) {
      console.warn("Failed to add column to backend, using mock data", err);
      newColumn = {
        id: `mock-col-${Date.now()}`,
        title,
        order: newOrder,
        tasks: []
      };
    }
    
    setBoard(prev => ({
      ...prev,
      columns: [...prev.columns, newColumn]
    }));
    
    if (newColumn.id.startsWith('mock-')) {
      // toast.info("Column added locally");
    } else {
      toast.success("Column added");
    }
  };

  // Update column title
  const editColumnTitle = async (columnId: string, newTitle: string) => {
    // Optimistic update
    setBoard(prev => ({
      ...prev,
      columns: prev.columns.map(col => 
        col.id === columnId ? { ...col, title: newTitle } : col
      )
    }));

    try {
      await updateColumn(columnId, newTitle);
    } catch (err) {
      console.warn("Failed to update column in backend", err);
    }
  };

  // Delete a column
  const removeColumn = async (columnId: string) => {
    // Optimistic update
    setBoard(prev => ({
      ...prev,
      columns: prev.columns.filter(col => col.id !== columnId)
    }));
    toast.success("Column deleted");

    try {
      await deleteColumn(columnId);
    } catch (err) {
      console.warn("Failed to delete column from backend", err);
    }
  };

  // Add a task to a column
  const addTask = async (columnId: string, title: string) => {
    const column = board.columns.find(col => col.id === columnId);
    if (!column) return;
    
    const newOrder = column.tasks.length;
    let newTask: Task;

    try {
      newTask = await createTask(columnId, title, newOrder);
    } catch (err) {
      console.warn("Failed to add task to backend, using mock data", err);
      newTask = {
        id: `mock-task-${Date.now()}`,
        title,
        column_id: columnId,
        order: newOrder
      };
    }
    
    setBoard(prev => ({
      ...prev,
      columns: prev.columns.map(col => {
        if (col.id === columnId) {
          return {
            ...col,
            tasks: [...col.tasks, newTask]
          };
        }
        return col;
      })
    }));
  };

  // Update task title
  const editTaskTitle = async (taskId: string, newTitle: string) => {
    // Optimistic update
    setBoard(prev => ({
      ...prev,
      columns: prev.columns.map(col => ({
        ...col,
        tasks: col.tasks.map(task => 
          task.id === taskId ? { ...task, title: newTitle } : task
        )
      }))
    }));

    try {
      await updateTask(taskId, newTitle);
    } catch (err) {
      console.warn("Failed to update task in backend", err);
    }
  };

  // Delete a task
  const removeTask = async (taskId: string) => {
    // Optimistic update
    setBoard(prev => ({
      ...prev,
      columns: prev.columns.map(col => ({
        ...col,
        tasks: col.tasks.filter(task => task.id !== taskId)
      }))
    }));

    try {
      await deleteTask(taskId);
    } catch (err) {
      console.warn("Failed to delete task from backend", err);
    }
  };

  // Move a task between columns or reorder within a column
  const moveTask = async (taskId: string, sourceColId: string, destColId: string, newIndex: number) => {
    const sourceColumn = board.columns.find(col => col.id === sourceColId);
    const destColumn = board.columns.find(col => col.id === destColId);
    
    if (!sourceColumn || !destColumn) return;
    
    const taskToMove = sourceColumn.tasks.find(task => task.id === taskId);
    if (!taskToMove) return;
    
    // Update local state
    setBoard(prev => {
      const newColumns = prev.columns.map(col => {
        // Remove task from source column
        if (col.id === sourceColId) {
          return {
            ...col,
            tasks: col.tasks.filter(task => task.id !== taskId)
          };
        }
        
        // Add task to destination column
        if (col.id === destColId) {
          const newTasks = [...col.tasks];
          
          // Insert task at new position
          newTasks.splice(newIndex, 0, {
            ...taskToMove,
            column_id: destColId
          });
          
          // Update order for all tasks in the destination column
          const updatedTasks = newTasks.map((task, index) => ({
            ...task,
            order: index
          }));
          
          return {
            ...col,
            tasks: updatedTasks
          };
        }
        
        return col;
      });
      
      return {
        ...prev,
        columns: newColumns
      };
    });

    // Update the task position in the database
    try {
      await updateTaskPosition(taskId, destColId, newIndex);
    } catch (err) {
      console.warn("Failed to move task in backend", err);
    }
  };

  // Reorder columns
  const moveColumn = async (columnId: string, newIndex: number) => {
    // Update local state
    setBoard(prev => {
      const columnToMove = prev.columns.find(col => col.id === columnId);
      if (!columnToMove) return prev;
      
      const newColumns = prev.columns.filter(col => col.id !== columnId);
      newColumns.splice(newIndex, 0, columnToMove);
      
      // Update order for all columns
      const updatedColumns = newColumns.map((col, index) => ({
        ...col,
        order: index
      }));
      
      return {
        ...prev,
        columns: updatedColumns
      };
    });

    try {
      await updateColumnOrder(columnId, newIndex);
    } catch (err) {
      console.warn("Failed to reorder columns in backend", err);
    }
  };

  return {
    board,
    isLoading,
    error,
    addColumn,
    editColumnTitle,
    removeColumn,
    addTask,
    editTaskTitle,
    removeTask,
    moveTask,
    moveColumn
  };
};
