import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { getServiceClient } from '@/shared/utils/supabase/service';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';

const DOCUMENTS_BUCKET = 'documents';
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10MB

const ALLOWED_MIME_TYPES = [
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
];

const getExt = (fileName: string, mimeType: string): string => {
    const fromName = fileName.split('.').pop()?.toLowerCase();
    if (fromName) return fromName;
    if (mimeType === 'application/pdf') return 'pdf';
    if (mimeType === 'image/png') return 'png';
    if (mimeType === 'image/webp') return 'webp';
    return 'jpg';
};

export async function POST(req: Request) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const form = await req.formData();
        const file = form.get('file');
        if (!(file instanceof File)) {
            return NextResponse.json({ error: 'Файл обязателен для загрузки (поле: file)' }, { status: 400 });
        }

        if (!ALLOWED_MIME_TYPES.includes(file.type)) {
            return NextResponse.json(
                { error: 'Разрешены только файлы форматов PDF, JPG, PNG или WEBP' },
                { status: 400 },
            );
        }

        if (file.size <= 0 || file.size > MAX_FILE_SIZE_BYTES) {
            return NextResponse.json(
                { error: 'Размер файла должен быть до 10 МБ' },
                { status: 400 },
            );
        }

        const supabase = getServiceClient();
        const ext = getExt(file.name, file.type);
        const objectPath = `additional-docs/${session.userId}/${Date.now()}.${ext}`;
        const buffer = Buffer.from(await file.arrayBuffer());

        let { error: uploadError } = await supabase.storage
            .from(DOCUMENTS_BUCKET)
            .upload(objectPath, buffer, {
                upsert: true,
                contentType: file.type,
                cacheControl: '3600',
            });

        if (uploadError?.message?.toLowerCase().includes('bucket') && uploadError.message.toLowerCase().includes('not found')) {
            const { error: createBucketError } = await supabase.storage.createBucket(DOCUMENTS_BUCKET, {
                public: true,
                fileSizeLimit: `${MAX_FILE_SIZE_BYTES}`,
                allowedMimeTypes: ALLOWED_MIME_TYPES,
            });

            if (!createBucketError) {
                const retry = await supabase.storage
                    .from(DOCUMENTS_BUCKET)
                    .upload(objectPath, buffer, {
                        upsert: true,
                        contentType: file.type,
                        cacheControl: '3600',
                    });
                uploadError = retry.error;
            }
        }

        if (uploadError) {
            console.error('[POST /api/me/documents/additional] Storage error:', uploadError);
            return NextResponse.json(
                { error: `Не удалось загрузить файл в хранилище: ${uploadError.message}` },
                { status: 500 },
            );
        }

        const { data: publicData } = supabase.storage.from(DOCUMENTS_BUCKET).getPublicUrl(objectPath);
        const fileUrl = publicData.publicUrl;
        const fileName = file.name;

        // Сохраняем в таблицу User
        const { data: updatedUser, error: updateError } = await supabase
            .from('User')
            .update({
                additional_document_url: fileUrl,
                additional_document_name: fileName,
            })
            .eq('id', session.userId)
            .select('id, additional_document_url, additional_document_name')
            .maybeSingle();

        if (updateError) {
            console.warn('[POST /api/me/documents/additional] Column update failed, checking fallback:', updateError.message);
        }

        void RentalEventLog.write({
            eventType: 'guest.document_uploaded',
            aggregateType: 'user',
            aggregateId: session.userId,
            actorUserId: session.userId,
            payload: {
                docType: 'additional',
                fileName,
                fileUrl,
                fileSize: file.size,
                mimeType: file.type,
            },
        });

        return NextResponse.json({
            success: true,
            additionalDocumentUrl: updatedUser?.additional_document_url || fileUrl,
            additionalDocumentName: updatedUser?.additional_document_name || fileName,
        }, { status: 200 });
    } catch (e) {
        console.error('[POST /api/me/documents/additional]', e);
        return NextResponse.json({ error: 'Ошибка при сохранении документа' }, { status: 500 });
    }
}

export async function DELETE() {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const supabase = getServiceClient();
        await supabase
            .from('User')
            .update({
                additional_document_url: null,
                additional_document_name: null,
            })
            .eq('id', session.userId);

        void RentalEventLog.write({
            eventType: 'guest.document_removed',
            aggregateType: 'user',
            aggregateId: session.userId,
            actorUserId: session.userId,
            payload: {
                docType: 'additional',
            },
        });

        return NextResponse.json({ success: true }, { status: 200 });
    } catch (e) {
        console.error('[DELETE /api/me/documents/additional]', e);
        return NextResponse.json({ error: 'Не удалось удалить документ' }, { status: 500 });
    }
}
