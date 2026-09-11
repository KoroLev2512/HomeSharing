import { NextResponse } from 'next/server';
import { loadSession } from '@/shared/lib/sessionGuards';
import { getServiceClient } from '@/shared/utils/supabase/service';
import { RentalEventLog } from '@/shared/lib/rentalEventLog';

export async function GET() {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    try {
        const supabase = getServiceClient();
        const { data, error } = await supabase
            .from('User')
            .select('*')
            .eq('id', session.userId)
            .maybeSingle();

        if (error) throw error;
        if (!data) return NextResponse.json({ error: 'User not found' }, { status: 404 });

        const activeRole = (data.active_role as 'guest' | 'host') || (data.isService ? 'host' : 'guest');

        let parsedPassportData: Record<string, any> = {};
        if (typeof data.passport === 'string' && data.passport.trim().startsWith('{')) {
            try {
                parsedPassportData = JSON.parse(data.passport);
            } catch (_) {}
        }

        return NextResponse.json({
            user: {
                id: data.id,
                email: data.email,
                name: data.name,
                image: data.image,
                isAdmin: Boolean(data.isAdmin),
                isHost: Boolean(data.isService),
                isUser: Boolean(data.isUser),
                activeRole,
                hasHostRole: Boolean(data.isService),
                hasGuestRole: Boolean(data.isUser ?? true),
                firstName: data.first_name || '',
                lastName: data.last_name || '',
                middleName: data.middle_name || '',
                phone: data.phone || '',
                passport: data.passport || '',
                birthDate: data.birth_date || parsedPassportData.birthDate || '',
                passportSeries: data.passport_series || parsedPassportData.passportSeries || '',
                passportNumber: data.passport_number || parsedPassportData.passportNumber || '',
                passportIssuedBy: data.passport_issued_by || parsedPassportData.passportIssuedBy || '',
                passportDepartmentCode: data.passport_department_code || parsedPassportData.passportDepartmentCode || '',
                passportIssuedDate: data.passport_issued_date || parsedPassportData.passportIssuedDate || '',
                registrationAddress: data.registration_address || parsedPassportData.registrationAddress || '',
                passportFileUrl: data.passport_file_url || parsedPassportData.passportFileUrl || null,
                passportFileName: data.passport_file_name || parsedPassportData.passportFileName || null,
                additionalDocumentUrl: data.additional_document_url || parsedPassportData.additionalDocumentUrl || null,
                additionalDocumentName: data.additional_document_name || parsedPassportData.additionalDocumentName || null,
                innIp: data.inn_ip || '',
                kppOoo: data.kpp_ooo || '',
                innOoo: data.inn_ooo || '',
                legalMode: data.legal_mode || 'ip',
                esiaSub: data.esia_sub || null,
                esiaVerifiedAt: data.esia_verified_at || null,
            },
        });
    } catch (e) {
        console.error('[GET /api/me]', e);
        return NextResponse.json({ error: 'Failed to fetch user profile' }, { status: 500 });
    }
}

export async function PATCH(req: Request) {
    const session = await loadSession();
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    let body: any;
    try {
        body = await req.json();
    } catch {
        return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }

    try {
        const supabase = getServiceClient();
        const updatePayload: Record<string, any> = {};

        // Обработка переключения роли хоста
        if (typeof body.isHost === 'boolean') {
            updatePayload.isService = body.isHost;
            if (body.isHost && !body.activeRole) {
                updatePayload.active_role = 'host';
            } else if (!body.isHost && !body.activeRole) {
                updatePayload.active_role = 'guest';
            }
        }

        // Обработка переключения активной роли (UC-4.1, UC-4.2)
        if (body.activeRole === 'guest' || body.activeRole === 'host') {
            updatePayload.active_role = body.activeRole;
            // Если переключаемся на владельца, гарантируем флаг isService = true
            if (body.activeRole === 'host') {
                updatePayload.isService = true;
            }
        }

        // Обработка персональных данных
        if (typeof body.firstName === 'string') updatePayload.first_name = body.firstName.trim();
        if (typeof body.lastName === 'string') updatePayload.last_name = body.lastName.trim();
        if (typeof body.middleName === 'string') updatePayload.middle_name = body.middleName.trim();
        if (typeof body.phone === 'string') updatePayload.phone = body.phone.trim();
        if (typeof body.passport === 'string') updatePayload.passport = body.passport.trim();
        if (typeof body.birthDate === 'string') updatePayload.birth_date = body.birthDate.trim();
        if (typeof body.passportSeries === 'string') updatePayload.passport_series = body.passportSeries.trim();
        if (typeof body.passportNumber === 'string') updatePayload.passport_number = body.passportNumber.trim();
        if (typeof body.passportIssuedBy === 'string') updatePayload.passport_issued_by = body.passportIssuedBy.trim();
        if (typeof body.passportDepartmentCode === 'string') updatePayload.passport_department_code = body.passportDepartmentCode.trim();
        if (typeof body.passportIssuedDate === 'string') updatePayload.passport_issued_date = body.passportIssuedDate.trim();
        if (typeof body.registrationAddress === 'string') updatePayload.registration_address = body.registrationAddress.trim();
        if (typeof body.additionalDocumentUrl !== 'undefined') updatePayload.additional_document_url = body.additionalDocumentUrl;
        if (typeof body.additionalDocumentName !== 'undefined') updatePayload.additional_document_name = body.additionalDocumentName;
        if (typeof body.innIp === 'string') updatePayload.inn_ip = body.innIp.trim();
        if (typeof body.kppOoo === 'string') updatePayload.kpp_ooo = body.kppOoo.trim();
        if (typeof body.innOoo === 'string') updatePayload.inn_ooo = body.innOoo.trim();
        if (typeof body.legalMode === 'string') updatePayload.legal_mode = body.legalMode;

        // Если переданы структурированные паспортные поля, упаковываем их в JSON для обратной совместимости поля passport
        const hasStructuredPassport = Boolean(
            body.passportSeries || body.passportNumber || body.passportIssuedBy ||
            body.passportDepartmentCode || body.registrationAddress || body.birthDate
        );
        if (hasStructuredPassport) {
            const passportDataObj = {
                passportSeries: body.passportSeries || '',
                passportNumber: body.passportNumber || '',
                birthDate: body.birthDate || '',
                passportIssuedBy: body.passportIssuedBy || '',
                passportDepartmentCode: body.passportDepartmentCode || '',
                passportIssuedDate: body.passportIssuedDate || '',
                registrationAddress: body.registrationAddress || '',
                additionalDocumentUrl: body.additionalDocumentUrl || null,
                additionalDocumentName: body.additionalDocumentName || null,
            };
            updatePayload.passport = JSON.stringify(passportDataObj);
        }

        // Обновляем общее имя пользователя
        if (body.firstName || body.lastName) {
            const combinedName = [body.firstName || '', body.lastName || ''].join(' ').trim();
            if (combinedName) {
                updatePayload.name = combinedName;
            }
        }

        if (Object.keys(updatePayload).length === 0) {
            return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
        }

        // Обновляем в Supabase с безопасным откатом, если какие-то поля схемы ещё не добавлены
        let updatedData: any = null;
        try {
            const { data, error } = await supabase
                .from('User')
                .update(updatePayload)
                .eq('id', session.userId)
                .select('*')
                .maybeSingle();

            if (error) throw error;
            updatedData = data;
        } catch (dbErr: any) {
            console.warn('[PATCH /api/me] Extended columns update failed, trying fallback to core fields:', dbErr.message);
            // Fallback на базовые поля (name, isService, passport, first_name, last_name, phone)
            const fallbackPayload: Record<string, any> = {};
            if (typeof updatePayload.isService !== 'undefined') fallbackPayload.isService = updatePayload.isService;
            if (typeof updatePayload.name !== 'undefined') fallbackPayload.name = updatePayload.name;
            if (typeof updatePayload.passport !== 'undefined') fallbackPayload.passport = updatePayload.passport;
            if (typeof updatePayload.first_name !== 'undefined') fallbackPayload.first_name = updatePayload.first_name;
            if (typeof updatePayload.last_name !== 'undefined') fallbackPayload.last_name = updatePayload.last_name;
            if (typeof updatePayload.middle_name !== 'undefined') fallbackPayload.middle_name = updatePayload.middle_name;
            if (typeof updatePayload.phone !== 'undefined') fallbackPayload.phone = updatePayload.phone;

            if (Object.keys(fallbackPayload).length > 0) {
                const { data, error } = await supabase
                    .from('User')
                    .update(fallbackPayload)
                    .eq('id', session.userId)
                    .select('*')
                    .maybeSingle();
                if (error) throw error;
                updatedData = data;
            }
        }

        if (body.activeRole && updatedData) {
            void RentalEventLog.write({
                eventType: 'user.role_switched',
                aggregateType: 'user',
                aggregateId: session.userId,
                actorUserId: session.userId,
                payload: {
                    newActiveRole: body.activeRole,
                },
            });
        }

        if (hasStructuredPassport && updatedData) {
            void RentalEventLog.write({
                eventType: 'guest.passport_submitted',
                aggregateType: 'user',
                aggregateId: session.userId,
                actorUserId: session.userId,
                payload: {
                    hasPassportSeries: Boolean(body.passportSeries),
                    hasPassportNumber: Boolean(body.passportNumber),
                    hasRegistrationAddress: Boolean(body.registrationAddress),
                },
            });
        }

        const activeRole = (updatedData?.active_role as 'guest' | 'host') || 
            (body.activeRole as 'guest' | 'host') || 
            (updatedData?.isService ? 'host' : 'guest');

        return NextResponse.json(
            {
                success: true,
                user: updatedData ? {
                    id: updatedData.id,
                    email: updatedData.email,
                    name: updatedData.name,
                    isAdmin: Boolean(updatedData.isAdmin),
                    isHost: Boolean(updatedData.isService),
                    isUser: Boolean(updatedData.isUser),
                    activeRole,
                    hasHostRole: Boolean(updatedData.isService),
                    hasGuestRole: Boolean(updatedData.isUser ?? true),
                    firstName: updatedData.first_name || body.firstName || '',
                    lastName: updatedData.last_name || body.lastName || '',
                    middleName: updatedData.middle_name || body.middleName || '',
                    phone: updatedData.phone || body.phone || '',
                    passport: updatedData.passport || body.passport || '',
                    birthDate: updatedData.birth_date || body.birthDate || '',
                    passportSeries: updatedData.passport_series || body.passportSeries || '',
                    passportNumber: updatedData.passport_number || body.passportNumber || '',
                    passportIssuedBy: updatedData.passport_issued_by || body.passportIssuedBy || '',
                    passportDepartmentCode: updatedData.passport_department_code || body.passportDepartmentCode || '',
                    passportIssuedDate: updatedData.passport_issued_date || body.passportIssuedDate || '',
                    registrationAddress: updatedData.registration_address || body.registrationAddress || '',
                    passportFileUrl: updatedData.passport_file_url || null,
                    passportFileName: updatedData.passport_file_name || null,
                    additionalDocumentUrl: updatedData.additional_document_url || body.additionalDocumentUrl || null,
                    additionalDocumentName: updatedData.additional_document_name || body.additionalDocumentName || null,
                    innIp: updatedData.inn_ip || body.innIp || '',
                    kppOoo: updatedData.kpp_ooo || body.kppOoo || '',
                    innOoo: updatedData.inn_ooo || body.innOoo || '',
                    legalMode: updatedData.legal_mode || body.legalMode || 'ip',
                } : null,
            },
            { status: 200 },
        );
    } catch (e) {
        console.error('[PATCH /api/me]', e);
        return NextResponse.json({ error: 'Failed to update profile' }, { status: 500 });
    }
}

export async function PUT(req: Request) {
    return PATCH(req);
}
