import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface RequestDataLetterPreviewProps {
    markdown: string;
}

export const RequestDataLetterPreview: React.FC<RequestDataLetterPreviewProps> = ({ markdown }) => {
    return (
        <div className="bg-[#F8F9FA] p-4 sm:p-6 rounded-[8px] border border-slate-200 overflow-y-auto max-h-[60vh]">
            <div className="bg-white border border-slate-200 rounded-[8px] p-6 sm:p-10 mx-auto max-w-4xl min-h-[29.7cm] text-slate-800 prose prose-sm sm:prose-base">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {markdown}
                </ReactMarkdown>
            </div>
        </div>
    );
};
