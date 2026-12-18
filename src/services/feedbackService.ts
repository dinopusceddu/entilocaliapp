import { supabase } from './supabase';
import { AppFeedback, FeedbackType, FeedbackStatus } from '../types';

const reporterFields = 'id,created_at,user_id,user_name,type,title,description,status';

export const submitFeedback = async (feedback: {
    type: FeedbackType;
    title: string;
    description: string;
    user_id: string;
    user_name: string;
}) => {
    const { data, error } = await supabase
        .from('app_feedback')
        .insert([
            {
                ...feedback,
                status: FeedbackStatus.OPEN,
                created_at: new Date().toISOString(),
            },
        ])
        .select(reporterFields)
        .single();

    if (error) {
        console.error('Error submitting feedback:', error);
        throw error;
    }

    return data as AppFeedback;
};

export const getAllFeedback = async () => {
    const { data, error } = await supabase.rpc('list_app_feedback_admin');

    if (error) {
        console.error('Error fetching feedback:', error);
        throw error;
    }

    return data as AppFeedback[];
};

export const getUserFeedback = async (userId: string) => {
    const { data, error } = await supabase
        .from('app_feedback')
        .select(reporterFields)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching user feedback:', error);
        throw error;
    }

    return data as AppFeedback[];
};

export const updateFeedbackStatus = async (id: string, status: FeedbackStatus, adminNotes?: string) => {
    const { error } = await supabase.rpc('update_app_feedback_admin', {
        feedback_id: id,
        new_status: status,
        new_notes: adminNotes ?? null,
    });

    if (error) {
        console.error('Error updating feedback status:', error);
        throw error;
    }

};

export const deleteFeedbackAsAdmin = async (id: string) => {
    const { error } = await supabase.rpc('delete_app_feedback_admin', { feedback_id: id });
    if (error) throw error;
};

export const deleteFeedback = async (id: string) => {
    const { error } = await supabase
        .from('app_feedback')
        .delete()
        .eq('id', id);

    if (error) {
        console.error('Error deleting feedback:', error);
        throw error;
    }
};
