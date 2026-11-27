import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const validRoles = ['gate_officer', 'receptionist', 'supervisor', 'manager', 'ict_admin'];

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const authorization = request.headers.get('Authorization');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!authorization || !supabaseUrl || !anonKey || !serviceRoleKey) {
    return new Response(JSON.stringify({ error: 'The request could not be authenticated.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return new Response(JSON.stringify({ error: 'A valid signed-in staff account is required.' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { data: profileData, error: profileError } = await userClient.rpc('get_my_profile');
  const profile = Array.isArray(profileData) ? profileData[0] : profileData;
  if (profileError || !profile || profile.id !== userData.user.id || !profile.active || profile.role !== 'ict_admin') {
    return new Response(JSON.stringify({ error: 'ICT administrator access is required.' }), {
      status: 403,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let payload: {
    action?: string;
    email?: string;
    fullName?: string;
    role?: string;
    department?: string;
    phone?: string;
  };
  try {
    payload = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Request body must be valid JSON.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
  if (payload.action !== 'invite') {
    return new Response(JSON.stringify({ error: 'Unsupported user management action.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const email = payload.email?.trim().toLowerCase();
  const fullName = payload.fullName?.trim();
  const role = payload.role;
  const department = payload.department?.trim();
  const phone = payload.phone?.trim() || null;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    || !fullName || fullName.length < 2 || fullName.length > 120
    || !role || !validRoles.includes(role)
    || !department || department.length > 120
    || (phone && !/^\+254[1-9][0-9]{8}$/.test(phone))) {
    return new Response(JSON.stringify({ error: 'Provide a valid email, full name, role, department, and optional Kenyan phone number.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: inviteData, error: inviteError } = await adminClient.auth.admin.inviteUserByEmail(email, {
    data: { full_name: fullName },
  });
  if (inviteError || !inviteData.user) {
    return new Response(JSON.stringify({ error: inviteError?.message ?? 'The invitation could not be created.' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  const { error: insertError } = await adminClient.from('profiles').insert({
    id: inviteData.user.id,
    full_name: fullName,
    role,
    department,
    phone,
    active: true,
  });
  if (insertError) {
    const { error: cleanupError } = await adminClient.auth.admin.deleteUser(inviteData.user.id);
    const detail = cleanupError
      ? 'The invitation was created but the staff profile could not be saved or safely rolled back. Contact the system administrator.'
      : insertError.message;
    return new Response(JSON.stringify({ error: detail }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  return new Response(JSON.stringify({ id: inviteData.user.id, email }), {
    status: 201,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});
