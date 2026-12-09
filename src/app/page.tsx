'use client';

import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase, Student } from '@/lib/supabase';
import { compressImageToBlob } from '@/lib/imageUtils';

export default function StudentCrudPage() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [authSubmitting, setAuthSubmitting] = useState(false);

  const [students, setStudents] = useState<Student[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<Student | null>(null);
  const [sname, setSname] = useState('');
  const [phone, setPhone] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [imageBlob, setImageBlob] = useState<Blob | null>(null);
  const [imageSizeKB, setImageSizeKB] = useState<number | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printingStudent, setPrintingStudent] = useState<Student | null>(null);

  const fetchStudents = async () => {
    setLoading(true);
    setError(null);
    const { data, error: fetchError } = await supabase
      .from('student')
      .select('*')
      .order('sid', { ascending: true });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setStudents(data || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: currentSession } }) => {
      setSession(currentSession);
      setAuthLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    (async () => {
      const { data, error: fetchError } = await supabase
        .from('student')
        .select('*')
        .order('sid', { ascending: true });
      if (cancelled) return;
      if (fetchError) {
        setError(fetchError.message);
      } else {
        setStudents(data || []);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [session]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthSubmitting(true);
    setAuthError(null);
    setAuthMessage(null);

    if (authMode === 'login') {
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        setAuthError(signInError.message);
      }
    } else {
      const { error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });
      if (signUpError) {
        setAuthError(signUpError.message);
      } else {
        setAuthMessage('สมัครสมาชิกสำเร็จ! กรุณาตรวจสอบอีเมลเพื่อยืนยัน (หากระบบเปิดยืนยันอีเมล) หรือลองเข้าสู่ระบบ');
        setAuthMode('login');
      }
    }

    setAuthSubmitting(false);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setStudents([]);
  };

  const openCreateModal = () => {
    setEditingStudent(null);
    setSname('');
    setPhone('');
    setImage(null);
    setImageBlob(null);
    setImageSizeKB(null);
    setIsModalOpen(true);
  };

  const openEditModal = (student: Student) => {
    setEditingStudent(student);
    setSname(student.sname);
    setPhone(student.phone);
    setImage(student.image || null);
    setImageBlob(null);
    setImageSizeKB(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingStudent(null);
    setSname('');
    setPhone('');
    setImage(null);
    setImageBlob(null);
    setImageSizeKB(null);
  };

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCompressing(true);
    setError(null);
    try {
      const compressedBlob = await compressImageToBlob(file, 800);
      setImageBlob(compressedBlob);
      setImageSizeKB(Math.round(compressedBlob.size / 1024));
      setImage(URL.createObjectURL(compressedBlob));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ไม่สามารถประมวลผลรูปภาพได้');
    } finally {
      setCompressing(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sname.trim() || !phone.trim()) return;

    setSaving(true);
    setError(null);

    let finalImageUrl = image;

    if (imageBlob) {
      const fileName = `student_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from('student-images')
        .upload(fileName, imageBlob, {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) {
        setError(`อัปโหลดรูปภาพไม่สำเร็จ: ${uploadError.message}`);
        setSaving(false);
        return;
      }

      const { data: publicUrlData } = supabase.storage
        .from('student-images')
        .getPublicUrl(fileName);

      finalImageUrl = publicUrlData.publicUrl;
    }

    if (editingStudent) {
      const { error: updateError } = await supabase
        .from('student')
        .update({ sname: sname.trim(), phone: phone.trim(), image: finalImageUrl })
        .eq('sid', editingStudent.sid);

      if (updateError) {
        setError(updateError.message);
      } else {
        closeModal();
        await fetchStudents();
      }
    } else {
      const { error: insertError } = await supabase
        .from('student')
        .insert([{ sname: sname.trim(), phone: phone.trim(), image: finalImageUrl }]);

      if (insertError) {
        setError(insertError.message);
      } else {
        closeModal();
        await fetchStudents();
      }
    }

    setSaving(false);
  };

  const handleDelete = async (student: Student) => {
    if (!confirm(`ต้องการลบข้อมูลของ "${student.sname}" ใช่หรือไม่?`)) return;

    setError(null);
    const { error: deleteError } = await supabase
      .from('student')
      .delete()
      .eq('sid', student.sid);

    if (deleteError) {
      setError(deleteError.message);
    } else {
      await fetchStudents();
    }
  };

  const handlePrint = (student: Student) => {
    setPrintingStudent(student);
    setTimeout(() => {
      window.print();
    }, 100);
  };

  const filteredStudents = students.filter(
    (s) =>
      s.sname.toLowerCase().includes(search.toLowerCase()) ||
      s.phone.includes(search)
  );

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-500">
        กำลังตรวจสอบสถานะการเข้าสู่ระบบ...
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 max-w-md w-full p-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold text-slate-900">
              {authMode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              ระบบจัดการข้อมูลนักศึกษา (Student CRUD)
            </p>
          </div>

          {authError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
              {authError}
            </div>
          )}

          {authMessage && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded-lg text-sm">
              {authMessage}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                อีเมล
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                รหัสผ่าน
              </label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="อย่างน้อย 6 ตัวอักษร"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={authSubmitting}
              className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              {authSubmitting
                ? 'กำลังดำเนินการ...'
                : authMode === 'login'
                ? 'เข้าสู่ระบบ'
                : 'สมัครสมาชิก'}
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-600">
            {authMode === 'login' ? (
              <>
                ยังไม่มีบัญชี?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                    setAuthMessage(null);
                  }}
                  className="text-indigo-600 font-medium hover:underline cursor-pointer"
                >
                  สมัครสมาชิก
                </button>
              </>
            ) : (
              <>
                มีบัญชีอยู่แล้ว?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('login');
                    setAuthError(null);
                    setAuthMessage(null);
                  }}
                  className="text-indigo-600 font-medium hover:underline cursor-pointer"
                >
                  เข้าสู่ระบบ
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          #print-student-card,
          #print-student-card * {
            visibility: visible;
          }
          #print-student-card {
            position: fixed;
            left: 0;
            top: 0;
            width: 85.6mm;
            height: 53.98mm;
            margin: 0;
            padding: 0;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          @page {
            size: 85.6mm 53.98mm;
            margin: 0;
          }
        }
      `}</style>

      <div className="min-h-screen bg-slate-50 py-10 px-4 sm:px-6 lg:px-8 print:hidden">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              ระบบจัดการข้อมูลนักศึกษา (Student CRUD)
            </h1>
            <p className="text-sm text-slate-500 mt-1">
              เชื่อมต่อกับ Supabase ตาราง <code className="bg-slate-200 px-1.5 py-0.5 rounded text-slate-700">public.student</code>
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-600 hidden sm:inline">
              {session.user.email}
            </span>
            <button
              onClick={openCreateModal}
              className="inline-flex items-center justify-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              + เพิ่มนักศึกษา
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center justify-center px-3.5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              ออกจากระบบ
            </button>
          </div>
        </div>

        {/* Search & Error */}
        <div className="mb-6">
          <input
            type="text"
            placeholder="ค้นหาตามชื่อหรือเบอร์โทรศัพท์..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full px-4 py-2.5 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
          />
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 text-red-700 rounded-lg text-sm">
            เกิดข้อผิดพลาด: {error}
          </div>
        )}

        {/* Table */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          {loading ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              กำลังโหลดข้อมูล...
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="p-10 text-center text-slate-500 text-sm">
              {search ? 'ไม่พบข้อมูลที่ค้นหา' : 'ยังไม่มีข้อมูลนักศึกษา'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4">SID</th>
                    <th className="py-3.5 px-4">รูปภาพ</th>
                    <th className="py-3.5 px-4">ชื่อ-นามสกุล</th>
                    <th className="py-3.5 px-4">เบอร์โทรศัพท์</th>
                    <th className="py-3.5 px-4">วันที่สร้าง</th>
                    <th className="py-3.5 px-4 text-right">จัดการ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm text-slate-700">
                  {filteredStudents.map((student) => (
                    <tr key={student.sid} className="hover:bg-slate-50 transition-colors">
                      <td className="py-3.5 px-4 font-medium text-slate-900">
                        {student.sid}
                      </td>
                      <td className="py-3.5 px-4">
                        {student.image ? (
                          <img
                            src={student.image}
                            alt={student.sname}
                            className="w-10 h-10 rounded-full object-cover border border-slate-200"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-xs text-slate-500">
                            ไม่มี
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4">{student.sname}</td>
                      <td className="py-3.5 px-4 font-mono text-slate-600">
                        {student.phone}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500 text-xs">
                        {new Date(student.created_at).toLocaleString('th-TH')}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          onClick={() => openEditModal(student)}
                          className="px-3 py-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 rounded-md transition-colors cursor-pointer"
                        >
                          แก้ไข
                        </button>
                        <button
                          onClick={() => handleDelete(student)}
                          className="px-3 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 rounded-md transition-colors cursor-pointer"
                        >
                          ลบ
                        </button>
                        <button
                          onClick={() => handlePrint(student)}
                          title="พิมพ์บัตรนักเรียน"
                          aria-label="พิมพ์บัตรนักเรียน"
                          className="inline-flex items-center justify-center p-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer align-middle"
                        >
                          <svg
                            xmlns="http://www.w3.org/2000/svg"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            className="w-4 h-4"
                          >
                            <polyline points="6 9 6 2 18 2 18 9" />
                            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
                            <rect width="12" height="8" x="6" y="14" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-bold text-slate-900 mb-4">
              {editingStudent ? 'แก้ไขข้อมูลนักศึกษา' : 'เพิ่มนักศึกษาใหม่'}
            </h2>
            <form onSubmit={handleSave} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  ชื่อ-นามสกุล
                </label>
                <input
                  type="text"
                  required
                  value={sname}
                  onChange={(e) => setSname(e.target.value)}
                  placeholder="เช่น นายสมชาย ใจดี"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  เบอร์โทรศัพท์
                </label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="เช่น 0812345678"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  รูปภาพ (ย่อขนาดอัตโนมัติไม่เกิน 800KB)
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="w-full text-sm text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100 cursor-pointer"
                />
                {compressing && (
                  <p className="text-xs text-indigo-600 mt-1">กำลังลดขนาดรูปภาพ...</p>
                )}
                {image && (
                  <div className="mt-3 flex items-center gap-3">
                    <img
                      src={image}
                      alt="Preview"
                      className="w-16 h-16 rounded-lg object-cover border border-slate-200"
                    />
                    <div className="text-xs text-slate-500">
                      {imageSizeKB !== null && <p>ขนาดไฟล์: ~{imageSizeKB} KB</p>}
                      <button
                        type="button"
                        onClick={() => {
                          setImage(null);
                          setImageBlob(null);
                          setImageSizeKB(null);
                        }}
                        className="text-red-600 hover:underline mt-1 cursor-pointer"
                      >
                        ลบรูปภาพ
                      </button>
                    </div>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
                >
                  {saving ? 'กำลังบันทึก...' : 'บันทึก'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>

      {/* Print-only ATM-sized Student ID Card (85.6mm x 53.98mm) */}
      {printingStudent && (
        <div
          id="print-student-card"
          className="hidden print:flex flex-col justify-between bg-white text-neutral-900 border border-neutral-800 rounded-[3mm] overflow-hidden"
          style={{ width: '85.6mm', height: '53.98mm' }}
        >
          {/* Header */}
          <div className="bg-neutral-900 text-white px-[4mm] py-[2.5mm] flex items-center justify-between">
            <span className="text-[11pt] font-bold tracking-wide">
              วิทยาลัยเทคนิคระยอง
            </span>
            <span className="text-[7pt] uppercase tracking-widest text-neutral-300">
              STUDENT ID
            </span>
          </div>

          {/* Body */}
          <div className="flex-1 flex items-center gap-[4mm] px-[4mm] py-[2.5mm] bg-neutral-50">
            {/* Photo */}
            <div className="w-[21mm] h-[27mm] bg-neutral-200 border border-neutral-400 rounded-[1.5mm] overflow-hidden flex-shrink-0 flex items-center justify-center">
              {printingStudent.image ? (
                <img
                  src={printingStudent.image}
                  alt={printingStudent.sname}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[7pt] text-neutral-500">ไม่มีรูป</span>
              )}
            </div>

            {/* Details */}
            <div className="flex-1 space-y-[1.8mm] text-[8.5pt] leading-tight">
              <div>
                <p className="text-[6.5pt] text-neutral-500 font-medium">รหัสนักเรียน</p>
                <p className="font-bold text-neutral-900 text-[10pt]">{printingStudent.sid}</p>
              </div>
              <div>
                <p className="text-[6.5pt] text-neutral-500 font-medium">ชื่อ - สกุล</p>
                <p className="font-semibold text-neutral-900 break-words">{printingStudent.sname}</p>
              </div>
              <div>
                <p className="text-[6.5pt] text-neutral-500 font-medium">เบอร์โทร</p>
                <p className="font-mono text-neutral-800">{printingStudent.phone}</p>
              </div>
            </div>
          </div>

          {/* Bottom Accent */}
          <div className="h-[2.5mm] bg-gradient-to-r from-neutral-900 via-neutral-700 to-neutral-900" />
        </div>
      )}
    </>
  );
}
